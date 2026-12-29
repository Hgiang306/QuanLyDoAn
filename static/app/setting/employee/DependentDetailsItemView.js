define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var itemTemplate = require("text!./tpl/employee_dependent_details.html"),
    schema = require("json!schema/EmployeeDependentSchema.json");
  var Helper = require("app/common/Helper");

  return Gonrin.ItemView.extend({
    template: itemTemplate,
    tagName: "tr",
    bindings: "dependent-bind",
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "employee_dependent_details",
    // filteredItems: [],
    foreignRemoteField: "id",
    foreignField: "employee_id",
    uiControl: {
      fields: [],
    },
    render: function () {
      const self = this;

      self.$el.find("#date_of_birth").datepicker({
        // additional CSS class
        classes: "",
        // language
        language: "en",
        // start date
        startDate: new Date(),
        // toDate();
        // custom date format
        dateFormat: "dd/mm/yyyy",
        // position
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("date_of_birth", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
      if (!!self.model.get("date_of_birth")) {
        self.$el
          .find("#date_of_birth")
          .datepicker()
          .data("datepicker")
          .selectDate(
            new Date(parseInt(self.model.get("date_of_birth")) * 1000)
          );
      }

      this.applyBindings();
    },
  });
});
