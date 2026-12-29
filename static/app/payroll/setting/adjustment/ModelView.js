define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/AdjustmentSchema.json");
  var Helper = require("app/common/Helper");

  var is_active_arr = require("json!app/constant/is_active.json");
  var adjustment_type_arr = require("json!app/constant/adjustment_type.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "adjustment",

    uiControl: {
      fields: [
        {
          field: "type",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: adjustment_type_arr
        },
        {
          field: "active",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: is_active_arr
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
                        self.getApp().getRouter().navigate(self.collectionName + "/collection");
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
          {
            name: "salary",
            type: "button",
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-sliders mr-1"></i> Salary',
            command: function (params) {
              const self = this;
              let salary_id = self.model.get("salary_id");
              if (!!salary_id) {
                let salary_path = "salary/model?id=" + salary_id;
                self.getApp().getRouter().navigate(salary_path);
              }
            },
            visible: function () {
              return true;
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
      self.selectize_salary();
    },

    load_salary: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      // if (!!query) {
      //   arr_filters.push({
      //     "$or": [
      //       { 'name_for_search': { '$likeI': query } },
      //       { 'salary_no': { '$likeI': query } },
      //     ]
      //   });
      // }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/salary?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          // console.log("response_user_compact================", response);
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_salary: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#salary_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose salary..',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let select_val = self.model.get("salary_id");
          let select_obj = self.model.get("salary");
          if (!!self.model.get("salary_id")) {
            self.$el.find("#salary_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
              salary_no: select_obj?.salary_no,
            });
            self.$el.find("#salary_id")[0].selectize.setValue(select_val);
          }
          self.load_salary(query, callback);
          // self.load_salary(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.salary_no) { text = text + item.salary_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.salary_no) { text = text + item.salary_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          // let obj = self.$el.find("#salary_id")[0].selectize.options[value];
          self.model.set("salary_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("salary_id", null);
          // self.model.set("name", null);
        },
      });
    },


  });
});
