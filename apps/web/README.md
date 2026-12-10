# @nonce/web

Vite, React 19, TypeScript, and Cypress starter workspace for the next frontend.

## Setup

Install workspace dependencies from the repository root, then download the Cypress binary once:

```shell
make setup
npm run cy:install -w @nonce/web
```

`make setup` sets `CYPRESS_INSTALL_BINARY=0` so non-web installs skip the Cypress binary.

## Commands

```shell
npm run dev:web                       # Start Vite on http://localhost:5174
npm run cy:run:component -w @nonce/web # Run Cypress component specs
npm run cy:open -w @nonce/web         # Open Cypress UI
npm run build -w @nonce/web           # Typecheck and build
npm run lint -w @nonce/web            # Run ESLint
npm run format:check:web              # Check Prettier formatting
```

## E2E Tests

Start the Vite dev server before you run E2E specs:

```shell
npm run dev:web
npm run cy:run -w @nonce/web
```
