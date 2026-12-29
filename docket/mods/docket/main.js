// Docket: one mod, six roles chosen by its block's props (model.js roleOf):
// the sidebar list, the empty drag strip above it, the tab bar (with the
// Files and Shots toggles), the status bar (which owns every key command),
// the label on split panes and the Shots panel. One folder because Herdr refuses imports from outside a mod's
// folder. model.js and turns.js are the same files as Index's
// (tests/docket.test.js keeps them so), and both layouts share one record
// of who waits on you.

import { View, div } from "gpui-kit";
import { props } from "herdr";
import { roleOf } from "./model.js";
import * as sidebar from "./sidebar.js";
import * as tabs from "./tabs.js";
import * as bar from "./bar.js";
import * as pane from "./pane.js";
import * as shots from "./shots.js";

const ROLES = { sidebar, tabs, bar, pane, shots, top: { render: () => div().size_full() } };

export default class Docket extends View {
  init(_p, cx) {
    // props() is this copy's block props; init's own argument doesn't carry them.
    const p = props();
    this.role = ROLES[roleOf(p)] ?? sidebar;
    this.role.init?.(this, p, cx);
  }

  render(cx) {
    return this.role.render(this, cx);
  }
}
