define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin"),
    template = require("text!./tpl/model.html");
  var schema = require("json!schema/LeaveTypeSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "leave_type",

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
              self.getApp().getRouter().navigate(self.collectionName + "/collection");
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
              self.model.destroy({
                success: function (model, response) {
                  self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                  // self.getApp().getRouter().navigate("OrganizationProv/collection");
                  self.getApp().getRouter().navigate(self.collectionName + "/collection");
                },
                error: function (model, xhr, options) {
                  self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                }
              });
              return;
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam('id');
            },
          },
        ],
      },
    ],

    render: function () {
      var self = this;
      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        this.model.set("id", model_id);
        loader.show();
        this.model.fetch({
          success: function (data) {
            loader.hide();
            self.applyBindings();
            // self.loadOnInit();
            self.switchUI();
          },
          error: function () {
            loader.hide();
            self.getApp().notify({ message: self.getApp().translate("system_error") }, { type: "danger" });
          },
        });
      } else {
        self.applyBindings();
        // self.loadOnInit();
        self.switchUI();
      }
    },
    saveModel: function () {
      var self = this;
      // this.getApp().showloading();
      // if (!self.validateData()) {
      //     self.getApp().hideloading();
      //     return false;
      // }
      self.model.save(null, {
        success: function (model, respose, options) {
          // console.log("respose=====",model,respose,options);
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
          self.getApp().hideloading();
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
          };
          self.getApp().hideloading();
        }
      });
    },
    loadOnInit: function () {
      const self = this;
    },
    switchUI: function () {
      let self = this;
      self.$el.find(".switch input[id='active']").unbind("click").bind("click", function ($event) {
        if ($(this).is(":checked")) {
          self.model.set("active", 1);
        } else {
          self.model.set("active", 0);
        }
      });
      if (self.model.get("active") && parseFloat(self.model.get("active")) > 0) {
        self.$el.find(".switch input[id='active']").prop("checked", true);
        // self.$el.find(".switch input[id='active']").html("dakjkjdsak");
      }
    },
  });
});
