# SynergyX AppSearch

## Summary

**SynergyX AppSearch** is a simple add-in for Exact Synergy Enterprise. It adds a search box to the portal header so users can find and open applications by typing part of the name.

## Features

- **Instant results:** the application list is loaded once and searched in the browser, without a server call per keystroke.
- **Forgiving search:** handles typos, partial words and any word order.
- **Keyboard friendly:** open with <kbd>Ctrl</kbd>+<kbd>K</kbd> and navigate without the mouse.
- **Recently opened:** the last 6 applications opened from the search box are listed when it is empty.
- **Synergy look:** soft neutral colors, with the accent color taken from the Synergy link color.

## Installation

To install the **SynergyX AppSearch** tool, follow these steps:

1. **Download the Add-in:**
   - Download the latest version of the add-in from the <a href="https://github.com/luckyendey/CSSynergyX.AppSearch/releases">releases page</a>.

2. **Install the Add-in:**
   - Extract the contents of the downloaded ZIP file (e.g., SynergyX.AppSearch-v1.x.zip) to a folder on your computer.
   - Copy all the extracted files and folders from SynergyX.AppSearch-v1.x directory.
   - Paste these files into the installation directory of your Exact Synergy Enterprise application. Ensure that you replace any existing files if prompted.

3. **Recycle the application pool** of Exact Synergy Enterprise, so the cached application list is rebuilt. Do the same after changing any `Applications.*.xml` or `Menu.*.xml` file.

4. **Verify Installation:**
   - Open Exact Synergy Enterprise application.
   - The search box will show on the left of the notification icon.
   - ![Description of the image](misc/images/img01-v2.png)

### Upgrading

Replace all of these together, then recycle the application pool. The new script does not work with an older callback page.

| Files | Location in the Synergy installation |
| --- | --- |
| `CSSynergyX.AppSearch.Core.dll`, `CSSynergyX.AppSearch.PageExtension.dll` | `bin` |
| `CSSynergyXAppSearch.js`, `CSSynergyXAppSearch.html`, `CSSynergyXAppSearchCallback.aspx` | `docs` |

## How to Use

1. **Open the search box:** click it or press <kbd>Ctrl</kbd>+<kbd>K</kbd>.

2. **Type what you are looking for:**
   - Words can be in any order and contain typos (e.g., "nw requset" finds "Request New").
   - Since a "Settings" application is present in almost every module, you can combine module, menu tab, group and application name (e.g., "system dtap setting" finds Settings under "System -> Setup -> DTAP Management").

3. **Open a result:** click it, or use the keys below.

| Key | Action |
| --- | --- |
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Go to the search box |
| <kbd>&uarr;</kbd> <kbd>&darr;</kbd> | Move through the results |
| <kbd>Enter</kbd> | Open in Synergy |
| <kbd>Ctrl</kbd>+<kbd>Enter</kbd> or <kbd>Ctrl</kbd>+click | Open in a new tab |
| <kbd>Esc</kbd> | Clear the text, then close |

![Description of the image](misc/images/img02-v2.png)

> Search results are not filtered by user permissions.

## How to Contribute

I greatly value contributions of all kinds, including those related to **security**, **performance**, **UI/UX**, and more, to enhance the SynergyX AppSearch add-in. Here’s how you can get involved:

1. **Fork the Repository:**
   - <p>Go to the <a href="https://github.com/luckyendey/CSSynergyX.AppSearch">repository</a> and click on Fork to create your own copy.</p>

2. **Make Your Changes:**
   - Clone your forked repository to your local machine:
     ```bash
     git clone https://github.com/luckyendey/CSSynergyX.AppSearch.git
     ```
   - Create a new branch for your changes:
     ```bash
     git checkout -b feature/your-feature-name
     ```
   - Implement your changes or fixes.

3. **Submit a Pull Request:**
   - Push your changes to your forked repository:
     ```bash
     git add .
     git commit -m "Describe your changes"
     git push origin feature/your-feature-name
     ```
   - Open a pull request in the original repository to propose your changes.

4. **Report Issues:**
   - If you find any bugs or have feature requests, please open an issue in the <a href="https://github.com/luckyendey/CSSynergyX.AppSearch/issues">issues tracker</a>.

## Credits

- Special thanks to the creators and maintainers of <a href="https://github.com/JakeBayer/FuzzySharp">FuzzySharp</a>. This library significantly simplified the implementation and made this project possible.

