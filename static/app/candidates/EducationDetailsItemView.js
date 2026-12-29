define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var itemTemplate = require("text!./tpl/education_details.html"),
    schema = require("json!schema/EmployeeEducationSchema.json");
  var Helper = require("app/common/Helper");

  return Gonrin.ItemView.extend({
    template: itemTemplate,
    tagName: "tr",
    bindings: "education-bind",
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "education_details",
    // filteredItems: [],
    foreignRemoteField: "id",
    foreignField: "employee_id",
    uiControl: {
      fields: [],
    },
    render: function () {
      const self = this;
      console.log("render Education");

      self.$el.find("#duration").datepicker({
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
          self.model.set("duration", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
      if (!!self.model.get("duration")) {
        self.$el
          .find("#duration")
          .datepicker()
          .data("datepicker")
          .selectDate(new Date(parseInt(self.model.get("duration")) * 1000));
      }

      this.applyBindings();
    },
  });
});
