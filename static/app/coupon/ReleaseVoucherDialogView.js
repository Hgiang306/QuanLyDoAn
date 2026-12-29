define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/release-voucher-dialog.html");
  var Helper = require("app/common/Helper");

  var schema = {
    promotion_id: {
      type: "string",
    },
    use_times: {
      type: "number",
      default: 1,
    },
    coupon_prefix: {
      type: "string",
    },
    coupon_type: {
      type: "string",
    },
    value: {
      type: "number",
      default: 0,
    },
    without_promotion_condition: {
      type: "boolean",
      default: false,
    },
    expired_time: {
      type: "number",
    },
    limit: {
      type: "number",
      default: 1,
    },
    workstation_id: {
      type: "number",
    },
  };
  var conponType = [
    { text: "Mã coupon", value: null },
    { text: "Mã voucher", value: "value" },
  ];

  return Gonrin.ModelDialogView.extend({
    template: template,
    modelSchema: schema,
    viewData: null,
    data: null,
    urlPrefix: "/api/v1/",
    collectionName: "coupon",
    uiControl: {
      fields: [
        {
          field: "promotion_id",
          uicontrol: "ref",
          textField: "promotion_name",
          valueField: "id",
          selectionMode: "single",
        },
        {
          field: "coupon_type",
          uicontrol: "combobox",
          textField: "text",
          valueField: "value",
          dataSource: conponType,
        },
        {
          field: "workstation_id",
          uicontrol: "ref",
          textField: "workstation_name",
          valueField: "id",
          selectionMode: "single",
        },
      ],
    },
    tools: null,

    render: function () {
      loader.show();
      var self = this;
      this.applyBindings();
      this.registerEvents();

      var timer = setTimeout(() => {
        self.switchUI();
        clearTimeout(timer);
      }, 150);
    },

    switchUI: function () {
      const self = this;
      self.$el
        .find(".switch input[id='without_condition_switch']")
        .unbind("click")
        .bind("click", function ($event) {
          if ($(this).is(":checked")) {
            self.model.set("without_promotion_condition", true);
          } else {
            self.model.set("without_promotion_condition", false);
          }
        });

      if (self.model.get("without_promotion_condition") == true) {
        self.$el
          .find(".switch input[id='without_condition_switch']")
          .trigger("click");
      }
    },

    validate: function () {
      const self = this;

      if (
        !parseInt(self.model.get("limit")) ||
        parseInt(self.model.get("limit")) <= 0
      ) {
        self
          .getApp()
          .notify(
            { message: "Nhập số lượng voucher muốn phát hành" },
            { type: "danger" }
          );
        return false;
      }

      if (!self.model.get("promotion_id")) {
        self
          .getApp()
          .notify(
            { message: "Chọn chương trình khuyến mãi" },
            { type: "danger" }
          );
        return false;
      }

      if (!self.model.get("expired_time")) {
        self
          .getApp()
          .notify(
            { message: "Chọn thời gian hết hạn mã voucher" },
            { type: "danger" }
          );
        return false;
      }

      if (
        self.model.get("coupon_prefix") &&
        self.model.get("coupon_prefix").length > 4
      ) {
        self
          .getApp()
          .notify(
            { message: "Quá độ dài quy định của mã bắt đầu" },
            { type: "danger" }
          );
        return false;
      }
      return true;
    },
  });
});
