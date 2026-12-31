#include "../jsapi/src/MinecraftRenderer/PublishedViewDistance.hpp"

int main() {
    using mcworld::publishedViewDistance;
    // 3x3 chunks at the spawn center and on opposite sides of the center chunk.
    if (publishedViewDistance(16,16,48,48,864,864,40,40) != 23) return 1;
    if (publishedViewDistance(16,16,48,48,864,864,32,40) != 15) return 2;
    if (publishedViewDistance(16,16,48,48,864,864,47.5f,40) != 15) return 3;
    // Finite-world boundaries don't collapse the ray length to zero.
    if (publishedViewDistance(0,0,48,48,864,864,.25f,.25f) != 23) return 4;
    if (publishedViewDistance(816,816,48,48,864,864,863.75f,863.75f) != 23) return 5;
    // A larger preload request does not change the published rectangle.
    if (publishedViewDistance(16,16,80,80,864,864,56,56) != 39) return 6;
    if (publishedViewDistance(16,16,400,400,864,864,216,216) != 184) return 7;
    return 0;
}
