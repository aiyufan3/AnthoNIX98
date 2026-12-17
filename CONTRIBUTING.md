# Contributing

Thank you for looking. Small, focused changes are the easiest to say yes to.

## Report a bug or suggest something

Open an [issue](https://github.com/rockaneroll/AnthoNIX98/issues/new/choose). Never put a key or anyone's private details in one.

**A security problem** goes to us privately: [report a vulnerability](https://github.com/rockaneroll/AnthoNIX98/security/advisories/new). Only the maintainer sees it. This is the way for anything that could expose a key, spend someone's money through the proxy, or run code in a visitor's browser.

## Send a change

1. For anything bigger than a fix, open an issue first, so we agree before you spend time on it. Issues marked `good first issue` are ready to pick up.
2. Fork, make a branch, and install:

   ```bash
   npm ci
   ```

3. Read [AGENTS.md](AGENTS.md). It holds the few rules of this repository, for people and for coding tools.
4. Make the change, with a test that fails without it.
5. Run everything, and save the new number of tests if you added some:

   ```bash
   npm run check
   npm run test:count -- --write
   ```

6. Open a pull request against `main`. Say what was there before, what is there now, and how you checked it. A picture helps when something looks different.

The check that reads commits expects a signed commit and a [GitHub noreply address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address). If that is a hurdle, say so in the pull request and we will sort it out.

By contributing you agree that your code is released under the [MIT License](LICENSE).

## What does not fit

- Runtime dependencies and frameworks
- Icons, sounds, fonts or pictures without a clear licence, and anything taken from Windows itself
- A copy of a commercial product's artwork or text
