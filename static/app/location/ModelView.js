define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/LocationSchema.json");
  // var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var countryOption = [
    { text: "Việt Nam", value: "vietnam" },
    { text: "Singapore", value: "singapore" },
  ];
  var stateOption = [
    { text: "Hà Nội", value: "hanoi" },
    { text: "Singapore", value: "singapore" },
  ];
  var time_zoneOption = [
    { text: "Ha Noi", value: "+7 GMT" },
    { text: "Singapore", value: "+8 GMT" },
  ];
  var schema = {
    name: {
      type: "string",
      length: 255,
    },
    mail_alias: {
      type: "string",
    },
    description: {
      type: "string",
    },
    address: {
      type: "json",
    },
    time_zone: {
      type: "string",
    },
    address_city: {
      type: "string",
      length: 30,
    },
    address_code: {
      type: "string",
      length: 30,
    },
    address_country: {
      type: "string",
      length: 30,
    },
    address_state: {
      type: "string",
      length: 30,
    },
    address_line: {
      type: "string",
    },
    address_line2: {
      type: "string",
    },
    address_pobox: {
      type: "string",
      length: 30,
    },
    is_active: {
      type: "boolean",
    },
    tenant_id: {
      type: "string",
    },
  };

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "location",
    uiControl: {
      fields: [
        {
          field: "address_country",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: countryOption,
        },
        {
          field: "address_state",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: stateOption,
        },
        {
          field: "time_zone",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: time_zoneOption,
        },
      ],
    },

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
        // loader.show();
        this.model.fetch({
          success: function (data) {
            // loader.hide();
            self.applyBindings();
            self.registerEvents();
          },
          error: function () {
            // loader.hide();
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
          // console.log("respose=====",model,respose,options);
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
        },
      });
    },
    registerEvents: function () {
      const self = this;
      self.selectizeCountry();
      self.selectizeDistrict();
    },
    loadCountry: function (query = "", callback) {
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
        "country?results_per_page=10" +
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

    selectizeCountry: function () {
      var self = this;
      var $select = self.$el.find("#country_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("country_id");
          let select_obj = self.model.get("country");
          if (!!self.model.get("country_id")) {
            self.$el.find("#country_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el.find("#country_id")[0].selectize.setValue(select_val);
          }

          self.loadCountry(query, callback);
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
          let obj = self.$el.find("#country_id")[0].selectize.options[value];
          self.model.set("country_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("country_id", null);
          // self.model.set("name", null);
        },
      });
    },

    // District

    loadDistrict: function (query = "", callback) {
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
        "district?results_per_page=10" +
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

    selectizeDistrict: function () {
      var self = this;
      var $select = self.$el.find("#district_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name"],
        preload: true,
        placeholder: "- Select -",
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get("district_id");
          // let select_obj = self.model.get("district");
          if (!!self.model.get("district_id")) {
            self.$el.find("#district_id")[0].selectize.addOption({
              id: select_val,
              // name: select_obj?.name,
            });
            self.$el.find("#district_id")[0].selectize.setValue(select_val);
          }

          self.loadDistrict(query, callback);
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
          let obj = self.$el.find("#district_id")[0].selectize.options[value];
          self.model.set("district_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("district_id", null);
          // self.model.set("name", null);
        },
      });
    },
  });
});
