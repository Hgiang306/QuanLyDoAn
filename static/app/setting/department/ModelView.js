define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/DepartmentSchema.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "department",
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

    /**
     *
     */
    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      if (id) {
        this.model.set("id", id);
        this.model.fetch({
          success: function (data) {
            self.applyBindings();
            self.registerEvents();
          },
          error: function () {
            self
              .getApp()
              .notify(
                { message: "Lỗi hệ thống, vui lòng thử lại sau." },
                { type: "danger" }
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
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self
            .getApp()
            .getRouter()
            .navigate(self.collectionName + "/collection");
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self
              .getApp()
              .notify(
                { message: "Có lỗi xảy ra, vui lòng thử lại sau" },
                { type: "danger" }
              );
          }
          // self.getApp().hideloading();
        },
      });
    },

    registerEvents: function () {
      const self = this;
      self.selectizeDepartmentLead();
      self.selectizeParentDepartment();
    },
    loadDeparmentLead: function (query = "", callback) {
      var self = this;
      var arr_filters = [
        { deleted: { $eq: false } },
        // { 'is_active': { '$eq': 1 } }
      ];

      if (!!query) {
        arr_filters.push({
          $or: [
            { employee_no: { $likeI: query } },
            { name: { $likeI: query } },
            { nick_name: { $likeI: query } },
            { email: { $likeI: query } },
          ],
        });
      }

      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      var url =
        (self.getApp().serviceURL || "") +
        self.urlPrefix +
        "employee?results_per_page=10" +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
          // self.controlSelectize();
        },
        error: function () {
          callback();
        },
      });
    },

    selectizeDepartmentLead: function () {
      var self = this;
      var $select = self.$el.find("#department_lead_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["employee_no", "name", "nick_name", "email"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("department_lead_id");
          if (!!self.model.get("department_lead_id")) {
            self.$el.find("#department_lead_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("department_lead_name"),
            });
            self.$el
              .find("#department_lead_id")[0]
              .selectize.setValue(select_val);
          }

          self.loadDeparmentLead(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="ten">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0 item_option_selectize">' +
                item.name +
                "</div>"
              : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#department_lead_id")[0].selectize.options[
            value
          ];
          self.model.set("department_lead_id", value);
          self.model.set("department_lead_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("department_lead_id", null);
          self.model.set("department_lead_name", null);
        },
      });
    },

    loadParentDepartment: function (query = "", callback) {
      var self = this;
      var arr_filters = [
        { deleted: { $eq: false } },
        // { 'is_active': { '$eq': 1 } }
      ];

      if (!!query) {
        arr_filters.push({
          $or: [{ name: { $likeI: query } }],
        });
      }

      var query_filter = {
        filters: {
          $and: arr_filters,
        },
        order_by: [{ field: "created_at", direction: "asc" }],
      };
      var url =
        (self.getApp().serviceURL || "") +
        self.urlPrefix +
        "department?results_per_page=10" +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
          // self.controlSelectize();
        },
        error: function () {
          callback();
        },
      });
    },

    selectizeParentDepartment: function () {
      var self = this;
      var $select = self.$el.find("#parent_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["department_id"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("parent_id");
          if (!!self.model.get("parent_id")) {
            self.$el.find("#parent_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("parent_name"),
            });
            self.$el.find("#parent_id")[0].selectize.setValue(select_val);
          }

          self.loadParentDepartment(query, callback);
        },
        render: {
          item: function (item, escape) {
            return (
              '<div class="item">' +
              (item.name
                ? '<span class="ten">' + escape(item.name) + "</span>"
                : "") +
              "</div>"
            );
          },
          option: function (item, escape) {
            var text = "";
            text = item.name
              ? '<div class=" float-left px-0 item_option_selectize">' +
                item.name +
                "</div>"
              : "";
            return '<div class=" px-2 border-bottom">' + text + "</div>";
          },
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#parent_id")[0].selectize.options[value];
          self.model.set("parent_id", value);
          self.model.set("parent_name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("parent_id", null);
          self.model.set("parent_name", null);
        },
      });
    },
  });
});
