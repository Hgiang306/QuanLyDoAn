define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/AttendanceUserSchema.json");
  var Helper = require("app/common/Helper");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "attendance_user",

    tools: [
      {
        name: "defaultgr",
        type: "group",
        groupClass: "toolbar-group",
        buttons: [
          {
            name: "back",
            type: "button",
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"), 
            command: function () {
              var self = this;
              self
                .getApp()
                .getRouter()
                .navigate(self.collectionName + "/collection");
            },
          },
          {
            name: "save",
            type: "button",
            buttonClass: "btn btn-success btn-sm waves-effect waves-light",
            label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
            command: function () {
              var self = this;
              self.saveModel();
            },
            visible: function () {
              return true;
            },
          },
          {
            name: "delete",
            type: "button",
            buttonClass: "btn btn-danger btn-sm waves-effect waves-light",
            label: '<i class="fas fa-times mr-1"></i> ' + gonrinApp().translate("Delete"),
            command: function () {
              var self = this;
              gonrin.dialog.confirm(
                gonrinApp().translate("confirm_delete"),
                function (result) {
                  if (result) {
                    self.model.destroy({
                      success: function (model, response) {
                        self.getApp().notify(
                          {
                            message: "Successfully",
                          },
                          { type: "success" }
                        );
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self
                          .getApp()
                          .getRouter()
                          .navigate(self.collectionName + "/collection");
                      },
                      error: function (model, xhr, options) {
                        self.getApp().notify("Xoá dữ liệu không thành công!");
                      },
                    });
                  }
                }
              );

              return;
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam("id");
            },
          },
        ],
      },
    ],
    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      if (id) {
        this.model.set("id", id);
        this.model.fetch({
          success: function (data) {
            self.registerEvents();
            self.applyBindings();
          },
          error: function () {
            self.getApp().notify(
              { message: "Lỗi hệ thống, vui lòng thử lại sau." },
              { type: "danger" }
            );
          },
        });
      } else {
        self.registerEvents();
        self.applyBindings();
      }
    },
    saveModel: function () {
      var self = this;
      self.model.save(null, {
        success: function (model, respose, options) {
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify({ message: xhr.responseJSON.message }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });
          }
        },
      });
    },
    registerEvents: function () {
      const self = this;
      
      self.$el.find("#active").combobox({
        textField: "text",
        valueField: "value",
        dataSource: [
          { text: "Active", value: true },
          { text: "Lock", value: false },
        ],
      });
    },

  });
});
