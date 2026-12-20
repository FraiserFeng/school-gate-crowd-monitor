#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const sandbox = {};
vm.runInNewContext(fs.readFileSync("monitor_logic.js", "utf8"), sandbox, { filename: "monitor_logic.js" });
const rules = sandbox.CampusMonitorRules;
assert.ok(rules, "rules module loaded");

const roi = { x: 0.2, y: 0.2, width: 0.6, height: 0.6 };
assert.equal(rules.validateRoiConfig({ configured: true, normalized: roi }).ok, true);
assert.equal(rules.validateRoiConfig({ configured: true, normalized: { x: 0.8, y: 0, width: 0.4, height: 0.2 } }).ok, false);
assert.equal(rules.isBottomCenterInRoi({ x: 30, y: 20, width: 10, height: 60 }, 100, 100, roi), true);
assert.equal(rules.isBottomCenterInRoi({ x: 5, y: 20, width: 10, height: 20 }, 100, 100, roi), false);
assert.equal(rules.isBottomCenterInRoi({ x: 45, y: 0, width: 10, height: 20 }, 100, 100, roi), true);
assert.equal(rules.isBottomCenterInRoi({ x: 45, y: 0, width: 10, height: 19 }, 100, 100, roi), false);

assert.equal(rules.median5([1, 3, 5, 7, 9, 100]), 7);
assert.equal(rules.median5([0, 0, 0]), 0);
assert.equal(rules.median5([]), null);

let state = { status: "normal", candidateSince: 0, releaseSince: 0, history: [] };
state = rules.advanceAlarm(state, 11, 1000, 10, 2000, 3000);
assert.equal(state.status, "normal");
state = rules.advanceAlarm(state, 11, 2999, 10, 2000, 3000);
assert.equal(state.status, "normal");
state = rules.advanceAlarm(state, 11, 3000, 10, 2000, 3000);
assert.equal(state.status, "alert");
assert.equal(state.history[0].count, 11);
state = rules.advanceAlarm(state, 10, 4000, 10, 2000, 3000);
assert.equal(state.status, "alert");
state = rules.advanceAlarm(state, 10, 6999, 10, 2000, 3000);
assert.equal(state.status, "alert");
state = rules.advanceAlarm(state, 10, 7000, 10, 2000, 3000);
assert.equal(state.status, "normal");
assert.equal(state.history.at(-1).status, "NORMAL");
assert.equal(rules.advanceAlarm({ status: "fault", history: [] }, 100, 9999, 10, 2000, 3000).status, "fault");

console.log("V1_2_LOGIC_TEST_PASS");
