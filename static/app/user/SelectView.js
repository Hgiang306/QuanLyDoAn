define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var template = require("text!./tpl/select-user-dialog.html"),
    schema = require("json!schema/UserSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");

  return Gonrin.CollectionDialogView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "user",
    textField: "display_name",
    selectedItems: null,

    uiControl: {
      fields: [],
    },

    tools: [
      {
        name: "defaultgr",
        type: "group",
        groupClass: "toolbar-group",
        buttons: [
          {
            name: "close",
            type: "button",
            buttonClass: "btn btn-danger btn-md margin-left-5",
            label: "Close",
            command: function () {
              this.close();
            },
          },
          {
            name: "select",
            type: "button",
            buttonClass: "btn btn-primary btn-md margin-left-5",
            label: "TRANSLATE:SELECT",
            command: function () {
              this.trigger("onSelected", self.selectedItems);
              this.close();
            },
          },
        ],
      },
    ],
    uiControl: {
      fields: [
        {
          field: "display_name",
          label: "Tên hiển thị",
        },
        {
          field: "phone",
          label: "Số điện thoại",
        },
        {
          field: "email",
          label: "Email",
        },
      ],
      onRowClick: function (event) {
        self.selectedItems = event.selectedItems;
      },
      selectionMode: "multiple",
      refresh: true,
    },
    render: function () {
        if (!!this.viewData?.selectionMode){
            this.uiControl.selectionMode = this.viewData?.selectionMode;
        }
      this.applyBindings();
    },
  });
});
