/**
 * The VTube Studio conversion kit that ships inside every export: Python / Node scripts that drive
 * PSD2Live, plus the rules the user's AI follows (AGENTS.md). Bundled as text and loaded on demand.
 *
 * In the repo the two rule files are named *.export.md so coding agents working on the studio
 * itself do not take them as instructions for this repository.
 */
const sources = import.meta.glob('./vtsKit/**/*', { query: '?raw', import: 'default' }) as Record<
  string,
  () => Promise<string>
>;

const RENAMED: Record<string, string> = {
  'AGENTS.export.md': 'AGENTS.md',
  'CLAUDE.export.md': 'CLAUDE.md',
};

export async function loadVtsKitFiles(): Promise<Array<{ path: string; text: string }>> {
  const keys = Object.keys(sources).sort();
  return Promise.all(
    keys.map(async (key) => {
      const rel = key.slice('./vtsKit/'.length);
      return { path: RENAMED[rel] ?? rel, text: await sources[key]() };
    })
  );
}
