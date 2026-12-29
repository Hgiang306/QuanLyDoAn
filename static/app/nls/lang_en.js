define(function (require) {
    var base = require("./en/base");
    var common = require("./en/common");
    var workspace = require("./en/workspace");
    var payroll = require("./en/payroll");
    var leave_tracker = require("./en/leave_tracker");

    return {
        "root": Object.assign({}, base.root, common.root, workspace.root, payroll.root, leave_tracker.root,
            {}
        )
    }
});