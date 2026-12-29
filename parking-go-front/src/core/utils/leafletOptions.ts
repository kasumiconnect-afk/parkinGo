import type { MapOptions } from 'leaflet';

/**
 * Leaflet 1.9.4 schedules an untracked 250ms CSS zoom completion callback.
 * Map.remove() deletes the pane without cancelling that callback, so navigating
 * during a zoom can call _onZoomTransitionEnd on a removed map (_leaflet_pos).
 * Use the public option to avoid that CSS transition in disposable React maps.
 * This keeps zoom controls, dragging and flyTo's cancellable animation working.
 */
export const LEAFLET_MAP_OPTIONS = {
  zoomAnimation: false,
} satisfies MapOptions;
