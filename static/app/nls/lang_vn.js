define(function (require) {
    var base = require("./vn/base");
    var common = require("./vn/common");
    var workspace = require("./vn/workspace");
    var payroll = require("./vn/payroll");
    var leave_tracker = require("./vn/leave_tracker");

    return {
        "root": Object.assign({}, base.root, common.root, workspace.root, payroll.root, leave_tracker.root,
            {}
        )
    }
});