#pragma once

// Directory handle identity for sandboxed hosts (PenOS miniapp runtime).
//
// The PenOS miniapp runtime rejects the classic stat family on directory
// handles with EINVAL (observed on-device for both fstat(dirfd) and
// stat("/path")). Identify handles through the raw statx(AT_EMPTY_PATH)
// syscall first — added in kernel 4.11 and not intercepted by the runtime's
// stat-family interposer — then a path-name stat, and finally degrade to an
// "unverified" identity instead of failing.
//
// Callers must keep re-opening path components with O_NOFOLLOW|O_DIRECTORY:
// that alone still rejects symlink swaps even when no handle metadata is
// available, in which case identity comparison is skipped by the caller.

#include <fcntl.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/types.h>
#include <unistd.h>

#include <cstdint>
#include <cstring>

namespace mcdirstat {

struct Identity {
    uint64_t device = 0;
    uint64_t inode = 0;
    bool verified = false;
};

#if defined(__linux__) && defined(__NR_statx)
// Kernel struct statx (ABI-stable). Defined locally so builds against older
// libc headers still compile; the kernel fills the low fields per the mask.
struct StatxBuffer {
    uint32_t mask;
    uint32_t blksize;
    uint64_t attributes;
    uint32_t nlink;
    uint32_t uid;
    uint32_t gid;
    uint16_t mode;
    uint16_t padding0;
    uint64_t ino;
    uint64_t size;
    uint64_t blocks;
    uint64_t attributesMask;
    int64_t atimeSec;
    uint32_t atimeNsec;
    uint32_t padding1;
    int64_t btimeSec;
    uint32_t btimeNsec;
    uint32_t padding2;
    int64_t ctimeSec;
    uint32_t ctimeNsec;
    uint32_t padding3;
    int64_t mtimeSec;
    uint32_t mtimeNsec;
    uint32_t padding4;
    uint32_t rdevMajor;
    uint32_t rdevMinor;
    uint32_t devMajor;
    uint32_t devMinor;
    uint64_t spare[14];
};

constexpr uint32_t StatxMaskBasic = 0x7ffu;
constexpr uint32_t StatxIno = 0x100u;

// glibc new_encode_dev: the same encoding fstat reports in st_dev.
inline uint64_t encodeDev(uint32_t major, uint32_t minor) {
    return uint64_t(minor & 0xffu) | (uint64_t(major) << 8) | (uint64_t(minor & ~0xffu) << 12);
}
#endif

// stat through an open handle (works for regular files and directories).
// The PenOS runtime interposer rejects fstat outright; statx(AT_EMPTY_PATH)
// on the same handle reaches the kernel untouched.
inline bool statHandle(int fd, struct stat& out) {
    if (::fstat(fd, &out) == 0) return true;
#if defined(__linux__) && defined(__NR_statx)
    StatxBuffer stx {};
    if (::syscall(__NR_statx, long(fd), "", AT_EMPTY_PATH | AT_SYMLINK_NOFOLLOW,
                  long(StatxMaskBasic), &stx) == 0 && (stx.mask & StatxMaskBasic) == StatxMaskBasic) {
        std::memset(&out, 0, sizeof(out));
        out.st_dev = encodeDev(stx.devMajor, stx.devMinor);
        out.st_ino = stx.ino;
        out.st_nlink = stx.nlink;
        out.st_mode = stx.mode;
        out.st_size = off_t(stx.size);
        out.st_mtim.tv_sec = decltype(out.st_mtim.tv_sec)(stx.mtimeSec);
        out.st_mtim.tv_nsec = decltype(out.st_mtim.tv_nsec)(stx.mtimeNsec);
        out.st_ctim.tv_sec = decltype(out.st_ctim.tv_sec)(stx.ctimeSec);
        out.st_ctim.tv_nsec = decltype(out.st_ctim.tv_nsec)(stx.ctimeNsec);
        return true;
    }
#endif
    return false;
}

inline Identity identify(int fd, const char* pathFallback = nullptr) {
    Identity id;
    struct stat info {};
    if (!statHandle(fd, info) &&
        !(pathFallback && pathFallback[0] == '/' && ::stat(pathFallback, &info) == 0))
        return id;
    id.device = uint64_t(info.st_dev);
    id.inode = uint64_t(info.st_ino);
    id.verified = true;
    return id;
}

// stat a named entry below a directory handle (fstatat with a statx fallback).
inline bool statAt(int dirfd, const char* name, struct stat& out, int flags = AT_SYMLINK_NOFOLLOW) {
    if (::fstatat(dirfd, name, &out, flags) == 0) return true;
#if defined(__linux__) && defined(__NR_statx)
    StatxBuffer stx {};
    if (::syscall(__NR_statx, long(dirfd), name, long(flags & ~AT_EMPTY_PATH),
                  long(StatxMaskBasic), &stx) == 0 && (stx.mask & StatxMaskBasic) == StatxMaskBasic) {
        std::memset(&out, 0, sizeof(out));
        out.st_dev = encodeDev(stx.devMajor, stx.devMinor);
        out.st_ino = stx.ino;
        out.st_nlink = stx.nlink;
        out.st_mode = stx.mode;
        out.st_size = off_t(stx.size);
        out.st_mtim.tv_sec = decltype(out.st_mtim.tv_sec)(stx.mtimeSec);
        out.st_mtim.tv_nsec = decltype(out.st_mtim.tv_nsec)(stx.mtimeNsec);
        out.st_ctim.tv_sec = decltype(out.st_ctim.tv_sec)(stx.ctimeSec);
        out.st_ctim.tv_nsec = decltype(out.st_ctim.tv_nsec)(stx.ctimeNsec);
        return true;
    }
#endif
    return false;
}

// Replacement check with graceful degradation: skip when either side lacks
// verified metadata (host provided none, or the capture predates statx).
// inode == 0 marks an unverified capture; Linux never uses inode 0.
inline bool identityChanged(const Identity& current, uint64_t storedDevice, uint64_t storedInode) {
    if (!current.verified || storedInode == 0) return false;
    return current.device != storedDevice || current.inode != storedInode;
}

} // namespace mcdirstat
