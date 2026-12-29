define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin"),
    template = require("text!./tpl/model.html");
  var schema = require("json!schema/LeaveRequestSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  // var MenuView = require('app/leave_tracker/MenuView');

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "leave_request",
    table_id: "#line_items",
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
      var id = this.getApp().getRouter().getParam("id");
      if (id) {
        this.model.set("id", id);
        loader.show();
        this.model.fetch({
          success: function (data) {
            loader.hide();
            self.applyBindings();
            self.loadOnInit();
            // self.switchUI();
          },
          error: function () {
            loader.hide();
            self.getApp().notify({ message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" });
          },
        });
      } else {
        self.applyBindings();
        self.loadOnInit();
        // self.switchUI();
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
      var self = this;

      self.$el.find("#from_time").datepicker({
        // additional CSS class
        classes: "",
        // language
        language: "vi",
        // start date
        startDate: new Date(),
        // toDate();
        // custom date format
        dateFormat: "dd/mm/yyyy",
        // position
        position: "top left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("from_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });

      if (!!self.model.get("from_time")) {
        self.$el.find("#from_time").datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("from_time")) * 1000))
      }

      self.$el.find("#to_time").datepicker({
        // additional CSS class
        classes: "",
        // language
        language: "vi",
        // start date
        startDate: new Date(moment().toDate()),
        // custom date format
        dateFormat: "dd/mm/yyyy",
        // position
        position: "top left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("to_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },

      });
      if (!!self.model.get("to_time")) {
        self.$el.find("#to_time").datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("to_time")) * 1000))
      }
      self.selectize_leave_type();
      self.selectize_employee();
      // self.registerMenu();
      self.render_odr_items();
    },
    switchUI: function () {
      let self = this;
      self.$el.find(".switch input[id='is_active']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("is_active", 1);
        } else {
          self.model.set("is_active", 0);
        }
      });
      if (self.model.get("is_active") && parseFloat(self.model.get("is_active")) > 0) {
        self.$el.find(".switch input[id='is_active']").prop("checked", true);
        // self.$el.find(".switch input[id='is_active']").html("dakjkjdsak");
      }
    },
    registerMenu: function () {
      let self = this;
      let menuView = new MenuView();
      // menuView.model.set("id", this.getApp().getRouter().getParam("id"));
      menuView.render();
      self.$el.find("#menu-container").empty();
      self.$el.find("#menu-container").append(menuView.$el);
      self.getApp().addActiveMenu("#summary");
    },
    render_odr_items: function () {
      var self = this;
      this.$el.find(this.table_id).find('table tbody').html('');
      // let line_items = self.model.get("line_items");      
      let line_items = [{ "stt": 1 }, { "stt": 1 }, { "stt": 1 }, { "stt": 1 }, { "stt": 1 }];
      let ord = 0;
      for (let i = 0; i < line_items.length; i++) {
        self.appendHtml(ord, line_items[i]);
        ord += 1;
      }
    },
    appendHtml: function (index = null, or_item = {}) {
      var self = this;
      console.log("or_item===========", or_item);
      let or_item_html = `<tr class="align-middle" data-inventory_id="${or_item?.inventory_id ?? ''}">
          <td class="text-center" colspan="1">${index + 1}</td>
          <td colspan="1">
              <div class="text-end">              
                  ${moment.unix(or_item?.expiry_date || 0).format("DD/MM/YYYY") ?? ''}
              </div>
          </td>
          <td class="text-end" colspan="1">                
              Full day
          </td>
      </tr>`;
      let trow_ = $(or_item_html).data("row_data", or_item);
      this.$el.find(this.table_id).find('table tbody').append(trow_);
    },
    load_leave_type: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'code': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      // if (!!self.viewData?.project_id) {
      //   extra_params = extra_params + "&project_id=" + self.viewData.project_id;
      // }
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/leave_type?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });

    },
    selectize_leave_type: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#leave_type_id").selectize({
        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose group project ....',
        selectOnTab: true,

        load: function (query, callback) {
          let leave_type_id = self.model.get('leave_type_id'); // chua optimize
          if (count == 0 && !!self.model.get('leave_type_name')) {
            self.$el.find('#leave_type_id')[0].selectize.addOption({
              id: leave_type_id,
              name: self.model.get('leave_type_name'),
            })
            self.$el.find('#leave_type_id')[0].selectize.setValue(leave_type_id);
            count += 1;
          }
          self.load_leave_type(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#leave_type_id")[0].selectize.options[value];
          self.model.set({
            "leave_type_id": value,
            "leave_type_name": obj.name
          });
        },
        onItemRemove: function (value) {
          self.model.set({
            "leave_type_id": null,
            "leave_type_name": null
          });
        }
      });
    },
    load_employee: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'code': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      // if (!!self.viewData?.project_id) {
      //   extra_params = extra_params + "&project_id=" + self.viewData.project_id;
      // }
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });

    },
    selectize_employee: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#employee_id").selectize({
        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose group project ....',
        selectOnTab: true,

        load: function (query, callback) {
          let employee_id = self.model.get('employee_id'); // chua optimize
          if (count == 0 && !!self.model.get('employee')) {
            self.$el.find('#employee_id')[0].selectize.addOption({
              id: employee_id,
              name: self.model.get('employee')?.name,
              name_for_search: self.model.get('employee')?.name_for_search,
              code: self.model.get('employee')?.code
            })
            self.$el.find('#employee_id')[0].selectize.setValue(employee_id);
            count += 1;
          }
          self.load_employee(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#employee_id")[0].selectize.options[value];
          self.model.set({
            "employee_id": value
          });
        },
        onItemRemove: function (value) {
          self.model.set({
            "employee_id": null
          });
        }
      });
    },

  });
});
