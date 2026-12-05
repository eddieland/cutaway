/**
 * E3.5 Horizon: hierarchical level of detail.
 *
 * E2.6 chose a level for each object. That stops paying off with distance: a town a kilometer
 * away is tens of thousands of objects that are each already a box, and a box cannot be made
 * simpler. The only move left is to merge. So the world is cut into a tree of tiles, and every
 * tile has one mesh baked for it that stands in for everything inside, with an error in meters.
 *
 * The walk down that tree is the page to read: packages/core/src/tile-select.ts. In brief:
 *
 *     error in pixels = tile's error (m) / distance to the tile (m) * pixels per radian
 *
 *     if that is within the allowed error:   draw this tile's stand-in, and stop
 *     otherwise:                             look at its four children instead
 *
 * A tile splits only once all four children have arrived, and merges back only with room to
 * spare (hysteresis). It moved to `core` when E7.1 needed the same world; the wiring that loads
 * each level and refines the tree once a frame is `buildHorizonWorld` in packages/kit.
 */
export {
    DEFAULT_ALLOWED_PX,
    HYSTERESIS,
    TileSelector,
    chunksWithinM,
    distanceToTileM,
    loadRadiusM,
    shareBudget,
    type HorizonSettings,
    type LiveTiles,
    type TileTree,
} from '@cutaway/core'
