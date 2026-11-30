# Export this WhatsApp chat (Chrome)

One keypress on WhatsApp Web exports the chat you are looking at, **without media**, and saves it as
`Downloads/Dadmin WhatsApp/<chat name>__<YYYY-MM-DD_HHmm>.zip`. Then `scripts/file-whatsapp-exports.mjs` unzips
it into `<data folder>/whatsapp/<group>/chat.txt`, keeps the zip in that group's `archive/`, and clears it from
Downloads. The weekly brief reads `chat.txt` and reports each group's age.

## What it does and does not do

It clicks WhatsApp's own menu, the same way you would: chat menu, Export chat (or More, then Export chat, on
older versions), Entire chat, Export. WhatsApp Web exports text only: a zip holding `chat.txt` and `chat.md`. It reads
only the chat's name from the page. It exports **one chat per keypress, only when you press it**. There is no
loop over chats, no schedule and no background reading.

That limit is deliberate. WhatsApp's terms forbid automated access, and accounts get banned for it; for a
parent, a banned account means losing the class group. A keypress you make while looking at the chat is a
faster click. A script that walks your chats on its own is a bot. Do not extend it into one.

WhatsApp changes its page often. When a step cannot find what it expects, a red note at the bottom of the page
says which step, and you finish that export by hand. Nothing is guessed.

## Install (once)

1. Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick this folder.
2. `chrome://extensions/shortcuts` → check that **Export the open WhatsApp chat for Dadmin** is
   <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> (or set your own).
3. Run the filer after exporting, or let a scheduled task run it:
   `node scripts/file-whatsapp-exports.mjs` (add `--dry-run` to see what it would do).

## Use

Open a group in WhatsApp Web, press the shortcut, wait for "Exported". Repeat for each group. Exports from
your phone or by hand also work: drop WhatsApp's `WhatsApp Chat - <name>.zip` in Downloads and the filer
picks it up, using the file's time as the export time.
