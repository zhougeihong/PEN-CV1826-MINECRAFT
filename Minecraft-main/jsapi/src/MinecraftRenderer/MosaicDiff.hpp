#pragma once
#include <cstdint>
#include <cstring>
#include <vector>

namespace mosaic {
// Input snapshots belong to the JS presenter. Never retain JS pointers or
// mutate its acknowledged colors before Canvas successfully paints the frame.
inline bool diff(const std::vector<uint32_t>& pixels, const uint8_t* offsets,
                 const uint8_t* colors, size_t tiles, std::vector<uint32_t>& out) {
    if (!offsets || !colors || !tiles || tiles > pixels.size()) return false;
    out.clear(); out.push_back(0x4d435231); out.push_back(uint32_t(tiles));
    for (size_t i=0; i<tiles; ++i) {
        uint32_t pos, prev;
        std::memcpy(&pos, offsets+4*i, 4); std::memcpy(&prev, colors+4*i, 4);
        const auto k = pos & 0x7fffffffu;
        if (k >= pixels.size()) return false;
        uint32_t rgb = pixels[k] & 0xffffffu;
        if (pos >> 31) rgb = (rgb & 0xf8fcf8u) | ((rgb >> 5) & 0x070007u) | ((rgb >> 6) & 0x000300u);
        if (prev != rgb) { out.push_back(uint32_t(i)); out.push_back(rgb); }
    }
    return out.size() < pixels.size(); // Also keeps packet length distinct from full-frame length.
}
}
