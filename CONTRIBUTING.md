# Contributing to statusband

Thanks for wanting to help. Ideas, bug reports and pull requests are all welcome.

## Report a bug or ask for a feature

Open an [issue](https://github.com/AnarchyzR/statusband/issues) and include:

- your Claude Code version and your VS Code extension version (`claude --version`, Extensions view);
- your operating system;
- what you did, what you expected, and what happened instead;
- a screenshot if it's a display problem.

## Send a change

1. Fork the repository and create a branch from `main`.
2. Make your change. Keep it small and focused on one thing.
3. Run the checks:

   ```
   claude plugin validate .
   claude plugin test .
   node --test tests/logic.check.ts
   ```

   All of them must pass. GitHub runs them again on Linux, Windows and macOS once you open the pull request.
4. Open a pull request that explains what changes and why.

## Text in both languages

The interface is in English and French. The French text is the key: write it in French, wrap it in `L('…')` in `hooks/band/register.tsx`, then add the English translation in `hooks/band/i18n.ts`. The test suite checks that no string is missing.

## Be kind

Say what you mean, assume good faith, and keep discussions about the code.
