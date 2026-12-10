**English** | [Deutsch](debugger.de.md) | [Italiano](debugger.it.md) | [Français](debugger.fr.md)

# Debugger: record a log for an issue

The debugger of Daikin Heat Pump Control shows what the integration sends to and receives from the heat pump over CAN
and UART. For an issue on GitHub, a **recording** helps the most: one file with all messages over a
few hours, including heating, hot water and defrost.

## 1. Switch on the debugger

1. *Settings → Devices & services → Daikin Heat Pump Control → Configure*.
2. Choose **Dashboard**.
3. Switch on **Debug panel in the sidebar** and save.

The sidebar now has the entry **Debugger** (administrators only).

## 2. The page at a glance

![Debugger](images/debugger/en-overview.png)

- At the top: what the page shows (live data) and buttons to export or import data.
- Below: the time span and the tabs **Charts** and **Log** with the messages of the heat pump.
- At the bottom: **Recordings**. That's all you need for an issue.

In the tab **Log**, the first line ends with **Master: yes**. If it says *no*, another Home
Assistant instance talks to the bridges. Then open the panel **Heat pump** and click **Become
master**, or stop the other instance.

## 3. Start a recording

1. Click **▸ Recordings** at the bottom of the page.
2. Keep the defaults: **Maximum duration 24 h** and all three **Goals** (*Hot water run*,
   *30 min heating*, *Defrost*).
3. Click **Start recording**.

![Start a recording](images/debugger/en-start.png)

The recording runs in Home Assistant. You can close the browser. It ends by itself 20 minutes after
all goals are reached, at the latest after the maximum duration. At 7 °C outside or warmer, the
heat pump does not need to defrost; that goal then counts as reached.

While it runs, the list shows which goals are reached (✔), running (●) or still open (◻):

![Recording running](images/debugger/en-running.png)

Don't restart Home Assistant during the recording; that interrupts it.

For a problem that you can reproduce right away, a short recording is enough: choose e.g.
**10 min**, untick the goals, start, reproduce the problem and click **Stop recording**.

## 4. Download and attach the file

![Download a recording](images/debugger/en-done.png)

1. Check the row of the recording:
   - **End**: *goals reached* or *complete* is best.
   - **TX / master**: should be *yes*.
2. Click **Download**. You get a file like `daikin-recording-20261209T180012Z.json.gz`.
3. On GitHub, drag the file into the text field of the issue or comment, or click below the field
   to choose it. GitHub accepts `.gz` files up to 25 MB; 24 hours are usually 5–15 MB.

The file holds the messages of the heat pump, the chosen indoor and outdoor unit and the versions
of the integration and the bridges. It holds no passwords and no network addresses.
