define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var filterschema = {
    text: {
      type: "string",
    },
  };

  return Gonrin.FilterView.extend({
    template: `<div><input type="text" filter-bind="value:text"  placeholder="Tìm kiếm" style="max-width: 225px; height: 34px; float: right;border-radius: 4px;"/></div>`,
    modelSchema: filterschema,
    urlPrefix: "/api/v1/",
    collectionName: "filter",
    sessionKey: "filter",
    bindings: "filter-bind",
    render: function () {
      var self = this;
      //session here
      this.getDataFromSession();
      this.applyBindings();

      self.model.on("change", function () {
        // khi nhan duoc thay doi tu text thi no thuc thi
        self.triggerFilter();
      });

      var $textEl = self.getFieldElement("text");
      var timer = null;
      $textEl.unbind("keyup").bind("keyup", function ($event) {
        // sau khi nhan xong bo tay ra : thi sau 1 s no set lai value cho text
        timer = setTimeout(function () {
          var val = $textEl.val();
          console.log("value : " + clone(val));

          self.model.set("text", clone(val));
        }, 1000);
      });

      $textEl.unbind("keypress").bind("keypress", function ($event) {
        if (timer) {
          clearTimeout(timer);
        }
      });
    },
  });
});
