# Code style

Use Oxfmt with the repository's `.oxfmtrc.json` for formatting and Oxlint with `.oxlintrc.json` for linting.

- Run `npm run format` to format `src/` and `vite.config.ts`.
- Before finishing a code change, run `npm run format:check` and `npm run lint`. Fix errors and any new warnings.
- Review changed code against the full guide. Check naming, feature boundaries, callback props, and test descriptions manually. Check that unbraced statements are single-line guards and that function expressions use arrows. Oxlint only checks part of these conventions.

## Functions

Use arrow functions throughout the codebase, including React components, hooks, utilities, and callbacks. Assign named functions to `const` bindings.

## TypeScript

Use `type` aliases instead of `interface` declarations for all named types, including object shapes and React props.

Let TypeScript infer function return types, including for exported functions.

Use string literal unions for fixed sets of string values, e.g. `type Status = 'idle' | 'loading' | 'success' | 'error'`.

Prefer `undefined` for missing values. Reserve `null` for explicitly empty values.

Never use `any`. Use `unknown` for values of uncertain type and narrow them before use.

## React props

Define a named props type using the component name followed by `Props`. Destructure props in the component parameter, as in `export const UserCard = ({ name }: UserCardProps) => <div>{name}</div>`.

## Exports

Use named exports directly on declarations, including components, hooks, utilities, and types.

## File names

Use PascalCase for component files (`UserCard.tsx`) and camelCase for hooks (`useUser.ts`) and utilities (`formatDate.ts`).

## Folder structure

Organize client code by feature. Keep each feature's components, hooks, and types together under `src/client/features/<feature>/`, for example `src/client/features/meals/`.

## Imports

Group imports in this order, with a blank line between groups.

1. External packages
2. Internal aliases (`@/`)
3. Relative imports
4. All type-only imports

Use separate `import type` declarations for types, even when importing values from the same module.

Use relative imports within a feature (`./MealCard`). For other features and shared client modules, use `@/` to import from `src/client/` (`@/components/Button`).

## Conditional rendering

Prefer guard clauses and early returns over nested ternaries for loading, error, and empty states. Call hooks in the same order before any conditional return.

## Braces

Use braces for control flow. You may omit them for single-line guard clauses such as `if (!user) return null`.

## Asynchronous code

Prefer `async`/`await` over `.then()` chains.

## Comments

Favor clear names and self-documenting code. Add a comment only when the reason for a decision is unclear from the code. Explain why the decision was made without restating what the code does.

## React component files

Define one React component per file, including small private components.

## Custom hooks

Extract complex or reusable component logic into custom hooks. Keep simple state local to the component.

## React event handlers

Keep simple handlers inline in JSX. Extract complex handlers into named arrow functions.

Prefix named event handlers with `handle` and callback props with `on`, as in `<MealForm onSave={handleSave} />`.

## Boolean names

Always prefix boolean names with a descriptive verb such as `is`, `has`, `can`, or `should`. Examples include `isLoading`, `hasError`, `canSubmit`, and `shouldRefresh`.

## Constants

Use `UPPER_SNAKE_CASE` for module-level constants such as `MAX_RETRIES` and `DEFAULT_LOCALE`. Functions declared with `const` retain their usual naming conventions, including hooks and React components.

## Styling

Use Tailwind utility classes by default. Write custom CSS only when utilities cannot express the required styling.

Use `clsx` for conditional class names, e.g. `className={clsx('rounded', isActive && 'bg-blue-500')}`.

Let Oxfmt sort Tailwind classes automatically in JSX and `clsx` calls.

## Tests

Place tests beside the source file they cover, using the same base name and a `.test.ts` or `.test.tsx` suffix.

Name tests by describing the expected behavior, for example `returns zero when no meals exist`.

## Framework and data contracts

- Vite loads the default export of `vite.config.ts`. Application modules use named exports.
- Keep the existing API and database field names, including `enabled`, `saved`, and `uncertain`. A `null` goal explicitly clears a target. Omitting `goals` from a settings update leaves targets unchanged.
- Tailwind handles layout and responsive styles. The progress bar width stays inline because it depends on the current intake and goal.
