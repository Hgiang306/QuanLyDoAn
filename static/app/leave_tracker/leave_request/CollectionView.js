define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/LeaveRequestSchema.json");
  var Helper = require("app/common/Helper");
  let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");

  let menu_template = require('text!app/menu/menu_leave_view.html');
  var MenuView = require("app/menu/MenuView");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");
  var ModelDialogView = require('app/leave_tracker/leave_request/ModelDialogView');

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "leave_request",
    handleReloadCollection: null,
    filterObj: {},
    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1
      },
      selectedTrClass: "bg-transparent",
      orderBy: [{ field: "created_at", direction: "desc" }],
      fields: [
        { field: "stt", label: "#", width: "60px" },
        {
          field: "leave_type_id", width: 200, label: gonrinApp().translate("Leave_Type"),
          template: function (rowData) {
            if (!!rowData && !!rowData.leave_type_name) {
              return `<div>${rowData.leave_type_name}</div>`;
            }
            return '<div>No type</div>';
          },
        },
        {
          field: "employee_id", width: 200, label: gonrinApp().translate("Employee"),
          template: function (rowData) {
            if (!!rowData && !!rowData.employee_id) {
              let text = rowData.employee?.name ? rowData.employee.name : '';
              return `<div>${text}</div>`;
            }
            return ' - ';
          },
        },
        {
          field: "from_time", width: 100, label: gonrinApp().translate("Start_time"),
          template: function (rowData) {
            if (!!rowData && !!rowData.from_time) {
              return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.from_time) ?? 0).format("DD/MM/YYYY") + '</div>';
            }
            return '';
          }
        },
        {
          field: "to_time", width: 100, label: gonrinApp().translate("End_time"),
          template: function (rowData) {
            if (!!rowData && !!rowData.to_time) {
              return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.to_time) ?? 0).format("DD/MM/YYYY") + '</div>';
            }
            return '';
          }
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var modelDialogView = new ModelDialogView({
            viewData: {
              "id": event.rowId,
              // "project_id": self.getApp().getRouter().getParam("project_id")
            }
          });
          modelDialogView.dialog();
        }
      },
      onRendered: function (event) {
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        if (totalRows > 0) {
          let fromRow = TemplateHelper.numberFormat(
            (this.collection.page - 1) * 15 + 1
          );
          let toRow = TemplateHelper.numberFormat(
            (this.collection.page - 1) * 15 + this.collection.length
          );
          this.$el.find("#tools_grid").css({ "font-size": "13px" });
          this.$el.find("#tools_grid").addClass("text-right text-primary");
          this.$el.find("#tools_grid").html(gonrinApp().translate("Display") + " " + fromRow + "-" +
            toRow + "/" + totalRows + " " + gonrinApp().translate("record"));
        }
      },
      refresh: true,
    },
    initialize: function () {
      // this.getApp().showloading();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.handleReloadCollection = Date.now();
      self.filterObj = {};
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");

      self.applyBindings();
      this.registerEvents();
      return this;
    },
    registerEvents: function () {
      var self = this;

      self.$el.find("#menu-container").html(menu_template);
      self.$el.find("#grid_search").val("");
      self.$el.find("#grid_search").attr({ "placeholder": self.getApp().translate("Enter_keywords") });
      let $textEl = self.$el.find("#grid_search");
      let time_outs = [];
      let stored_val = null;
      $textEl.unbind("keyup").bind("keyup", function (event) {
        if (stored_val !== $textEl.val()) {
          time_outs.push(setTimeout(function () {
            self.reloadCollection();
          }, 600));
          stored_val = $textEl.val();
        }
      });
      $textEl.unbind("keypress").bind("keypress", function (event) {
        let time_outs_lenght = time_outs.length;
        if (time_outs_lenght > 0) {
          for (let i = 0; i < time_outs_lenght; i++) {
            clearTimeout(time_outs[i]);
          }
        }
      });
      self.$el.find('#btn_create').click(function () {
        // var path = self.collectionName + '/model';
        // self.getApp().getRouter().navigate(path);
        var modelDialogView = new ModelDialogView({
          viewData: {
            // "id": event.rowId,
            // "project_id": self.getApp().getRouter().getParam("project_id")
          }
        });
        modelDialogView.dialog();
      });

      // self.selectize_group_project();
      self.$el.find('#btn_refresh').click(function () {
        self.reloadCollection();
      });
      self.$el.find('#btn_clear_filter').click(function () {
        self.$el.find("#grid_search").val('');
        self.$el.find("#leave_type_id")[0].selectize.clear();
        self.$el.find("#employee_id")[0].selectize.clear();
        self.filterObj = {};
        self.reloadCollection();
      });
      // self.$el.find('#nums_per_page').combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: nums_per_page_lst,
      //   value: "10"
      // });
      // self.$el.find('#nums_per_page').on('change.gonrin', function (event) {
      //   self.uiControl.pagination.page = 1;
      //   self.uiControl.pagination.pageSize = event.value;
      //   self.reloadCollection();
      //   self.$el.find("#grid_search input").focus().select();
      // });
      self.selectize_category("leave_type");
      // self.selectize_category("employee");
      self.selectize_employee();
      new MenuView().register_button(self.$el);
    },
    reloadCollection: function () {
      var self = this;
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.uiControl.filters = self.getFilterObj();
          let page_options = {
            "orderBy": self.uiControl.orderBy,
            "pagination": self.uiControl.pagination,
          };
          self.getCollectionElement().data('gonrin').options(page_options);
          self.getCollectionElement().data('gonrin').filter(self.uiControl.filters, self.uiControl.extra_params);
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { "$and": [] };
      // var search_name = self.$el.find("#grid_search").val().trim();
      // if (!!search_name) {
      //   obj["$and"].push({
      //     "name_for_search": { "$likeI": self.getApp().convert_khongdau(search_name) }
      //   })
      // }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          obj["$and"].push({
            [key]: { "$eq": element }
          })
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },
    load_category: function (query = '', category, callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } }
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
      let path_selectize = category;
      if (category === "employee") {
        path_selectize = 'employee';
        // path_selectize = 'employee_selectize';
      }
      var ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + path_selectize +
        "?results_per_page=7" + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: ajax_url,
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
    selectize_category: function (category) {
      var self = this;
      // let category_text =  category.replaceAll("_", " ")
      let selectize_placeholder = self.getApp().translate("Choose") + " " +
        self.getApp().translate(self.getApp().title_case(category)).toLowerCase() + ' ...';
      var $select = self.$el.find(`#${category}_id`).selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search"],
        preload: true,
        placeholder: selectize_placeholder,
        selectOnTab: true,

        load: function (query, callback) {
          self.load_category(query, category, callback);
        },
        render: {
          item: function (item, escape) {
            let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
            return '<div class="item_selectize px-2">' + html + '</div>';
          },
          option: function (item, escape) {
            let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
            return '<div class="option_item_selectize px-2">' + html + '</div>';
          }
        },

        onItemAdd: function (value, $item) {
          self.filterObj[category + "_id"] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          delete self.filterObj[category + "_id"];
          self.reloadCollection();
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
            { 'employee_no': { '$likeI': query } },
            { 'email': { '$likeI': query } },
            { 'nick_name': { '$likeI': query } }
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
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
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
    selectize_employee: function (input_id) {
      var self = this;
      let selectize_placeholder = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Employee").toLowerCase() + ' ...';
      var $select = self.$el.find("#employee_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: selectize_placeholder,
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_employee(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          self.filterObj['employee_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          self.filterObj['employee_id'] = null;
          self.reloadCollection();
        }
      });
    },
  });
});
