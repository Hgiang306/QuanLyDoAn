define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/BannerSchema.json");
  var Helper = require("app/common/Helper");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "banner",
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
              let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                  <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                  <div style="text-align: center; font-size: 1.5rem;">
                    <div class="mt-2">Are you sure you want to delete?</div>
                  </div>
              </div>`;
              
              gonrin.dialog.confirm(message_, function (result) {
                if (result) {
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
                }
              });
              if (window.matchMedia('(max-width: 576px)').matches) {
                $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
              } else {
                $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
              }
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
        this.model.fetch({
          success: function (data) {
            self.applyBindings();
            self.registerEvents();
          },
          error: function () {
            self.getApp().notify(
              { message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" }
            );
          },
        });
      } else {
        self.applyBindings();
        self.registerEvents();
      }
    },
    saveModel: function () {
      var self = this;
      self.model.save(null, {
        success: function (model, respose, options) {
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self.getApp().notify(
              { message: "Có lỗi xảy ra, vui lòng thử lại sau" }, { type: "danger" }
            );
          }
        },
      });
    },
    registerEvents: function () {
      var self = this;

      self.switchUI();

      let publish_at_el = self.$el.find("#publish_at");
      publish_at_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("publish_at", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("publish_at")) {
        publish_at_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("publish_at")) * 1000))
      } else { publish_at_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(0, 0, 0, 0))) }

    },
    switchUI: function () {
      var self = this;
      self.$el.find(".switch input[id='active']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("active", true);
        } else {
          self.model.set("active", false);
        }
      });
      if (!!self.model.get("active")) {
        self.$el.find(".switch input[id='active']").prop("checked", true);
      }
    },
  });
});
