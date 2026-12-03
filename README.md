# FoE Companion

A small add-on that runs alongside the **FoE Hammer** or **FoE Helper** browser extension and brings a couple of quality-of-life improvements that aren't in the originals.

---

## What it adds

### 1. Copy text anywhere
FoE Hammer and FoE Helper normally block you from selecting or copying text inside their panels. This add-on lifts that restriction — you can now highlight any text and copy it with Ctrl+C as you would on any normal web page.

---

### 2. "All Buildings" tab in Daily Production

The Productions panel gets a new **first tab** that shows every building in your city in a single list — not split up by what they produce.

**Why is this useful?**

When you open the Productions panel you usually have to hop between tabs (Forge Points, Goods, Supplies…) to check what's ready and what isn't. The All Buildings tab gives you the complete picture at a glance:

- **Collection status** — buildings that are ready to collect show a "Done" label highlighted in green. Buildings that aren't ready yet show the exact time they will be — either as a clock time or a "in X minutes" countdown depending on your extension settings.
- **Motivated / Star status** — each building shows whether it has been aided (motivated). If you use self-aid kits you can quickly see which buildings still need attention before you collect.
- **Era** — the age each building belongs to is shown next to its name. You can click the Era column header to sort and group buildings by age, which makes it easy to see the full picture when your city spans multiple eras.

In short: one tab, everything visible, no switching around.

---

### 3. Guild Expedition attempts alert *(Hammer and Helper)*

When you have Guild Expedition attempts available, the companion makes sure you don't miss them.

**HUD button highlight** — with FoE Helper, the GE Results button in the Helper panel gets an amber glow and outline when the alert condition is met. It's visually distinct from Helper's own red "data missing" state so it doesn't cause confusion. (FoE Hammer has no such button, so there you get the map marker only.)

**Map marker** — a warning icon appears above the GE ship on the city map, bobbing gently so it catches your eye. A round badge in the bottom-left corner of the icon shows your current available attempt count at a glance.

Click the icon (or the GE ship) to hide it. It comes back by itself:
- when you gain another attempt, or after one hour if your attempts are already full (8);
- when you leave the GE map and still have attempts left. While you're inside GE, the marker stays hidden.

Two trigger modes, selectable in the companion options:

- **Attempts ≥ threshold** — fires when GE is running and your available attempt count is at or above a number you set (1–8). Good if you want a nudge only when you have several tries stocked up.
- **GE in progress** — fires whenever GE is active and not yet complete, regardless of attempt count.

The marker tracks the GE ship as you pan and zoom the map, and disappears on its own when GE ends or completes.

---

### 4. GB Calculator tweaks *(Hammer and Helper)*

Small improvements to the GB Calculator when viewing someone else's Great Building.

**Wider hover target on empty rows** — the +/- profit column shows a dash when a spot is open and no calculation is needed. That dash is only a few pixels wide, making it awkward to hover for the tooltip. The companion widens the hit area and changes the cursor to a crosshair so you can aim at it reliably.

**"Place locked at" click-to-fill** — the profit tooltip shows a "place locked at" amount: the minimum FP you need to contribute to guarantee nobody can outbid you. The companion adds a small 🔒 line directly below the profit value showing that amount. Click it and it fills straight into the in-game FP input box, the same way clicking the FP cost in column 2 does. If you've already put FP into that building, it fills only the difference (locked at 1,000 and you paid 200 → fills 800); hover the 🔒 line to see the breakdown. Once you've paid enough, it shows a ✓.

---

### 5. Ship alert for Oceanic Terminal and Arctic Harbor *(Hammer and Helper)*

A warning icon appears above a terminal whenever it needs you:

- **Ship is back:** cargo is waiting to be collected.
- **Ship is in port:** cargo collected, but the ship hasn't been sent out again yet.

While the ship is away, there's no icon. As soon as you send the ship, the icon disappears, and it comes back by itself when the ship returns.

Clicking the icon or opening the terminal hides it. If the ship still hasn't been sent 45 seconds later, the icon comes back as a reminder.

The companion draws its map icons (ship, GE, collect arrows) itself, so they work the same with FoE Hammer and FoE Helper, and they never interfere with Helper's own building markers. They only show while your city is on screen.

---

### 6. GBG sector alerts to the guild chat

Lets you tell your guild about a Guild Battlegrounds sector with one click.

In the **Next Up** list of the Battlegrounds panel, every sector gets a ✉ button. Open the guild message thread you want to post in, then click ✉ next to a sector. The companion types a ready-made message into the thread's text box, so all that's left is pressing send.

The message is built from:

- the **sector name**
- the **minutes left** until it unlocks (left out if it's already open)
- **Race** and/or **Important**: two toggle buttons above the list; switch them on to add those words
- an **action word** (default "Go") that's added only when the sector is already open
- an optional **prefix** and **postfix** of your own

All of these words can be changed in the companion options, and leaving a field empty removes it. Example: `A3X 5min Race`, or `A3X Race Go` once the sector is open.

If the companion can't reach the text box, the message is copied to your clipboard instead, so you can paste it yourself.

---

### 7. Collect finder *(Hammer and Helper)*

In a big city, finding the last two or three buildings that are ready to collect can take minutes. The game's own collect icons are easy to miss.

When only a few buildings are ready (10 or fewer by default, changeable in the options), a small 🔍 button appears on the top strip of your city, left of the era name, showing how many there are. Click it and a big gold arrow points at each of them. Finished and plundered buildings both count.

Collect a building and its arrow goes away; clicking an arrow removes it too. Click the button again to remove all arrows. The button only shows in your own city.

---

## Installation

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `foe-companion` folder.
5. Repeat in any other Chrome profile where you play.

FoE Hammer and FoE Helper are unmodified and continue to update automatically from the Chrome Web Store.
