// Entry of the module the integration loads on every page: defines the view,
// the card with its editor and the panel.

import { CARD_TYPE, DaikinHeatPumpCard, EDITOR_TYPE } from "./card";
import { DaikinHeatPumpCardEditor } from "./editor";
import { DaikinDebuggerCanSend } from "./can-send";
import { DaikinDebuggerCharts } from "./charts";
import { DaikinDebuggerPanel } from "./debugger";
import { DaikinDefrost } from "./defrost";
import { DaikinDebuggerRecordings } from "./recordings";
import { DaikinRegisterArea } from "./registers";
import { bundleLanguage, localize } from "./localize";
import { DaikinHeatPumpPanel } from "./panel";
import { DaikinSettings } from "./settings";
import { DaikinTimePrograms } from "./time-programs";
import { DaikinHeatPumpView } from "./view";

const define = (name: string, element: CustomElementConstructor): void => {
  if (!customElements.get(name)) customElements.define(name, element);
};

define("daikin-heat-pump-view", DaikinHeatPumpView);
define(CARD_TYPE, DaikinHeatPumpCard);
define(EDITOR_TYPE, DaikinHeatPumpCardEditor);
define("daikin-heat-pump-panel", DaikinHeatPumpPanel);
define("daikin-time-programs", DaikinTimePrograms);
define("daikin-defrost", DaikinDefrost);
define("daikin-settings", DaikinSettings);
define("daikin-debugger-panel", DaikinDebuggerPanel);
define("daikin-debugger-recordings", DaikinDebuggerRecordings);
define("daikin-debugger-can-send", DaikinDebuggerCanSend);
define("daikin-debugger-charts", DaikinDebuggerCharts);
define("daikin-register-area", DaikinRegisterArea);

interface CustomCard {
  type: string;
  name: string;
  description: string;
  preview: boolean;
  documentationURL?: string;
}

const registry = window as unknown as { customCards?: CustomCard[] };
registry.customCards ??= [];
if (!registry.customCards.some((card) => card.type === CARD_TYPE)) {
  const language = bundleLanguage(
    document.documentElement.lang || navigator.language,
  );
  registry.customCards.push({
    type: CARD_TYPE,
    name: localize(language, "card.name"),
    description: localize(language, "card.description"),
    preview: true,
    documentationURL: "https://github.com/wrfz/daikin-heat-pump-control",
  });
}

declare global {
  interface HTMLElementTagNameMap {
    "daikin-heat-pump-view": DaikinHeatPumpView;
    "daikin-heat-pump-card": DaikinHeatPumpCard;
    "daikin-heat-pump-card-editor": DaikinHeatPumpCardEditor;
    "daikin-heat-pump-panel": DaikinHeatPumpPanel;
    "daikin-debugger-panel": DaikinDebuggerPanel;
    "daikin-debugger-recordings": DaikinDebuggerRecordings;
    "daikin-debugger-can-send": DaikinDebuggerCanSend;
    "daikin-debugger-charts": DaikinDebuggerCharts;
    "daikin-defrost": DaikinDefrost;
    "daikin-settings": DaikinSettings;
  }
}
