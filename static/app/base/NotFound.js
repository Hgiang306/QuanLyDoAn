define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var template = require("text!./404.html");
  return Gonrin.View.extend({
    template: template,
    render: function () {
      this.applyBindings();

      this.$el.find("#btn_back").on("click", () => {
        Backbone.history.history.back();
      });
    },
  });
});
