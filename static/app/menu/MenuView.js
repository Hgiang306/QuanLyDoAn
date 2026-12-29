define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    class MenuView {
        constructor(options) { }

        register_button(the_el) {
            if (!the_el) { return false; }
            let nav_active_id = Backbone.history.getFragment();
            the_el.find("#menu-container").find(`[data-table_type]`).removeClass("nav-active");
            the_el.find("#menu-container").find(`[data-table_type="${nav_active_id}"]`).addClass("nav-active");
        }
    }

    return MenuView;
});