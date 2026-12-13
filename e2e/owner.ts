export const OWNER_PASSWORD = "e2e-password-0123456789";

/** The session of the owner, saved next to the data directory the config gives the run. */
export const ownerState = () => `${process.env.DEMAIN_E2E_DATA_DIR}.owner.json`;
