#pragma once

namespace mcworld {
// A streaming window is chunk-aligned, but the camera is not. Limit the
// spherical ray range to the nearest edge beyond which chunks may be missing.
// A finite world's outer border is NOT a missing chunk: don't collapse the
// range when the camera approaches it. Leave a one-cell seam guard.
inline int publishedViewDistance(int ox, int oz, int width, int depth,
                                 int worldWidth, int worldDepth, float eyeX, float eyeZ) {
    float reach = float(width < depth ? width : depth) * .5f;
    const auto limit = [&](float margin) { if (margin < reach) reach = margin; };
    if (ox > 0) limit(eyeX - ox);
    if (oz > 0) limit(eyeZ - oz);
    if (ox + width < worldWidth) limit(float(ox + width) - eyeX);
    if (oz + depth < worldDepth) limit(float(oz + depth) - eyeZ);
    // Keep the established production limit at the largest supported radius.
    return reach <= 2 ? 1 : reach >= 185 ? 184 : int(reach) - 1;
}
} // namespace mcworld
