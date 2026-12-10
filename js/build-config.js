// @ts-check
/**
 * Build-time feature flags. Public builds keep `dendrite: null`; internal builds
 * overwrite this file during staging with the internal overlay.
 * @type {{ dendrite: { appUrl: string } | null }}
 */
export const BUILD = {
  dendrite: null,
};
