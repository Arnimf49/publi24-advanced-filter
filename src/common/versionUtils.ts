type VersionEntry = {
  version: string;
};

const parseVersion = (version: string): number[] =>
  (version.match(/\d+/g) ?? []).map(part => parseInt(part, 10));

const compareVersions = (a: string, b: string): number => {
  const aParts = parseVersion(a);
  const bParts = parseVersion(b);

  for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
    const diff = (aParts[i] ?? 0) - (bParts[i] ?? 0);

    if (diff !== 0) {
      return diff;
    }
  }

  return 0;
};

/**
 * Returns the entries that are newer than the last seen version.
 * Versions are compared numerically part by part, so a seen version does not
 * have to exist in the history (e.g. "3.15" still resolves correctly between
 * "3.14.1" and "3.16").
 */
const getNewVersions = <T extends VersionEntry>(versionHistory: T[], seenVersion: string | null): T[] => {
  if (!seenVersion) {
    return [];
  }

  return versionHistory.filter(entry => compareVersions(entry.version, seenVersion) > 0);
};

export const versionUtils = {
  getNewVersions,
};
