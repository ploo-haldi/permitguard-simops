import ResolverModule from '@forge/resolver';
import { checkPermit, boardForProjectMeta, seedDemo } from '../lib/jira.js';

// @forge/resolver is CommonJS with exports.default; depending on bundler
// interop the default import is either the class or the exports object
// wrapping it ("out_namespaceObject is not a constructor" live). Unwrap once.
const Resolver = ResolverModule?.default ?? ResolverModule;

const resolver = new Resolver();

resolver.define('getAssessment', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  const projectKey = context?.extension?.project?.key;
  if (issueKey) return { mode: 'issue', assessment: await checkPermit(issueKey) };
  if (projectKey) {
    const { board, truncated } = await boardForProjectMeta(projectKey);
    return { mode: 'board', projectKey, board, truncated };
  }
  throw new Error('Open PermitGuard from a Jira issue or project page.');
});

resolver.define('seedDemo', async ({ context }) => {
  // Seed only into the project the user is looking at, never a payload key.
  const projectKey = context?.extension?.project?.key;
  if (!projectKey) throw new Error('Project key is required to load the demo plant.');
  const created = await seedDemo(projectKey);
  const { board, truncated } = await boardForProjectMeta(projectKey);
  return { created, board, truncated };
});

export const handler = resolver.getDefinitions();
