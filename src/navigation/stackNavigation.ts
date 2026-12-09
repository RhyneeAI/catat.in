import { NotionWorkspaceTarget } from '../services/notionService';

export type NavRoute =
  | { name: 'home' }
  | { name: 'editor'; noteId: string }
  | { name: 'notion'; accountId?: string }
  | { name: 'notionPage'; page: NotionWorkspaceTarget }
  | { name: 'trash' }
  | { name: 'profile' }
  | { name: 'accountSecurity' }
  | { name: 'connectedServices' }
  | { name: 'syncSettings' };

export function isSameRoute(a: NavRoute, b: NavRoute): boolean {
  if (a.name !== b.name) {
    return false;
  }
  if (a.name === 'editor' && b.name === 'editor') {
    return a.noteId === b.noteId;
  }
  if (a.name === 'notion' && b.name === 'notion') {
    return a.accountId === b.accountId;
  }
  if (a.name === 'notionPage' && b.name === 'notionPage') {
    return a.page.id === b.page.id;
  }
  return true;
}

export function pushRoute(stack: NavRoute[], nextRoute: NavRoute): NavRoute[] {
  if (stack.length === 0) {
    return [nextRoute];
  }
  const top = stack[stack.length - 1];
  if (isSameRoute(top, nextRoute)) {
    return stack;
  }
  return [...stack, nextRoute];
}

export function popRoute(stack: NavRoute[]): {
  nextStack: NavRoute[];
  popped: boolean;
} {
  if (stack.length <= 1) {
    return { nextStack: stack, popped: false };
  }
  return {
    nextStack: stack.slice(0, stack.length - 1),
    popped: true,
  };
}

export function replaceTopRoute(
  stack: NavRoute[],
  nextRoute: NavRoute
): NavRoute[] {
  if (stack.length === 0) {
    return [nextRoute];
  }
  return [...stack.slice(0, stack.length - 1), nextRoute];
}
