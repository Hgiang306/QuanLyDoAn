define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var setting_menu = require("text!./tpl/setting_menu.html");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var CONSTANT = require("app/common/Constants");

  return Gonrin.View.extend({
    template: setting_menu,

    render: function () {
      // this.applyBindings();
      const self = this;
      this.onInit();

      self.$el.find('[data-link]').click(function () {
        let link = this.dataset.link;
        self.getApp().getRouter().navigate(link);
      });
    },

    onInit: function () {
      const self = this;

    },



  });
});
