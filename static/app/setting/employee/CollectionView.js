define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/EmployeeSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  var employeeStatusOption = [
    { text: "Active", value: 1 },
    { text: "Terminated", value: 2 },
    { text: "Deceased", value: 3 },
    { text: "Resigned", value: 4 },
  ];
  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "employee",
    uiControl: {
      orderBy: [
        // { field: "employee_no", direction: "asc" }
      ],
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      fields: [
        { field: "stt", label: "#", width: 30 },
        {
          field: "employee_no", label: gonrinApp().translate("Code"), width: 100,
          template: function (rowData) {
            return rowData.employee_no || "-";
          },
        },
        {
          field: "name", label: "Employee Name", width: 300,
          template: function (rowData) {
            return rowData.name || "-";
          },
        },
        {
          field: "date_of_joining", label: "Date Of Joining", width: 300,
          template: function (rowData) {
            if (!!rowData && !!rowData.date_of_joining) {
              return (
                '<div  style="min-width: 150px">' +
                moment
                  .unix(parseInt(rowData.date_of_joining) ?? 0)
                  .format("DD/MM/YYYY") +
                "</div>"
              );
            }
            return "-";
          },
        },
        {
          field: "roles", label: "Roles", width: 300,
          template: function (rowData) {
            return rowData.roles || "-";
          },
        },
        {
          field: "present_address", label: "Location", width: 300,
          template: function (rowData) {
            return rowData.present_address || "-";
          },
        },
        {
          field: "status", label: "Employee Status", width: 300,
          template: function (data) {
            var statusText = employeeStatusOption.find(function (item) {
              return item.value === data.status;
            });
            return statusText ? statusText.text : "-";
          },
        },
        // {
        //   field: "phone_number",
        //   label: "Số điện thoại",
        //   width: 100,
        //   template: function (rowData) {
        //     if (!!rowData && !!rowData.phone_number) {
        //       return (
        //         '<div class="text-dark text-center">' +
        //         rowData.phone_number +
        //         "</div>"
        //       );
        //     }
        //     return "";
        //   },
        // },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var path = this.collectionName + "/model?id=" + event.rowId;
          this.getApp().getRouter().navigate(path);
        }
      },

      selectedTrClass: "",

      onRendered: function (event) {
        // this.getApp().hideloading();
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        let fromRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + 1
        );
        let toRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + this.collection.length
        );
        this.$el.find("#tools_grid").css({ "font-size": "13px" });
        this.$el.find("#tools_grid").addClass("text-right text-primary");
        this.$el
          .find("#tools_grid")
          .html(
            "Hiển thị " + fromRow + "-" + toRow + "/" + totalRows + " bản ghi"
          );
      },
    },
    initialize: function () {
      this.getApp().showloading();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.handleReloadCollection = Date.now();
      self.filterObj = {};
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");
      self.$el.find("#grid_search").val("");
      self.$el.find("#grid_search").attr({ placeholder: self.getApp().translate("Enter_search_content") });
      let $textEl = self.$el.find("#grid_search");
      let time_outs = [];
      let stored_val = null;
      $textEl.unbind("keyup").bind("keyup", function (event) {
        if (stored_val !== $textEl.val()) {
          time_outs.push(
            setTimeout(function () {
              self.reloadCollection();
            }, 600)
          );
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
      self.applyBindings();
      this.registerEvents();
      return this;
    },
    registerEvents: function () {
      var self = this;

      // self.selectize_group();
      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_history").click(function () {
        var path = "/employee/employee_change_history";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        // self.$el.find("#organization_id")[0].selectize.clear();
        self.$el.find("#group_project_id")[0].selectize.clear();
        // self.$el.find("#member_id")[0].selectize.clear();
        // self.$el.find('input')[0].selectize.clear();
        self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      self.$el.find("#nums_per_page").combobox({
        textField: "text",
        valueField: "value",
        dataSource: nums_per_page_lst,
        value: "10",
      });
      self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
        self.uiControl.pagination.page = 1;
        self.uiControl.pagination.pageSize = event.value;
        self.reloadCollection();
        self.$el.find("#grid_search input").focus().select();
      });
      self.getApp().hideloading();
    },
    reloadCollection: function () {
      // handleReloadCollection
      var self = this;
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.uiControl.filters = self.getFilterObj();
          let page_options = {
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };

          self.getCollectionElement().data("gonrin").options(page_options);
          self
            .getCollectionElement()
            .data("gonrin")
            .filter(self.uiControl.filters, self.uiControl.extra_params);

          let curr_options = {
            filters: self.uiControl.filters,
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };
          let project_coll_options_stringtify = JSON.stringify(curr_options);
          storejs.set("PROJECT_COLL_OPTIONS", project_coll_options_stringtify);
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { $and: [] };
      var search_name = self.$el.find("#grid_search").val().trim();
      if (!!search_name) {
        obj["$and"].push({
          $or: [
            {
              name_for_search: {
                $likeI: self.getApp().convert_khongdau(search_name),
              },
            },
          ],
        });
      }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          obj["$and"].push({
            [key]: { $eq: element },
          });
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },
    fillFilterObj: function () {
      var self = this;
      let project_coll_options_stringtify = storejs.get("PROJECT_COLL_OPTIONS");
      console.log(
        "project_coll_options_stringtify=========",
        project_coll_options_stringtify
      );
      let project_coll_options = JSON.parse(project_coll_options_stringtify);
      self.uiControl.filters = project_coll_options["filters"];
      self.uiControl.orderBy = project_coll_options["orderBy"];
      self.uiControl.pagination = project_coll_options["pagination"];

      if (!!project_coll_options["pagination"]) {
        if (!!project_coll_options["pagination"]["pageSize"]) {
          self.$el
            .find("#nums_per_page")
            .data("gonrin")
            .setValue(project_coll_options["pagination"]["pageSize"]);
        }
      }
      if (
        !!project_coll_options["filters"] &&
        !!project_coll_options["filters"]["$and"]
      ) {
        for (
          let i = 0, len = project_coll_options["filters"]["$and"].length;
          i < len;
          i++
        ) {
          const element = project_coll_options["filters"]["$and"][i];
          // if (!!element['ngay_tiepnhan'] && !!element['ngay_tiepnhan']['$gte']) {
          //     self.$el.find('#tu_ngay').data("gonrin").setValue(element['ngay_tiepnhan']['$gte']);
          //     continue;
          // }
          // if (!!element['ngay_tiepnhan'] && !!element['ngay_tiepnhan']['$lt']) {
          //     self.$el.find('#den_ngay').data("gonrin").setValue(element['ngay_tiepnhan']['$lt']);
          //     continue;
          // }
          if (!!element["trang_thai"]) {
            self.$el
              .find("#trang_thai")
              .data("gonrin")
              .setValue(element["trang_thai"]["$eq"]);
            continue;
          }
          // if (!!element['name_for_search']) {
          //     self.$el.find("#grid_search").val(element['name_for_search']['$likeI']);
          //     continue;
          // }
        }
      }
    },
    // load_group: function (query = '', callback) {
    //   var self = this;
    //   // let currUserId = self.getApp().currentUser?.id;
    //   var arr_filters = [
    //     { 'deleted': { '$eq': false } }
    //   ];

    //   var query_filter = {
    //     "filters": {
    //       "$and": arr_filters
    //     },
    //     "order_by": [{ "field": "name", "direction": "asc" }]
    //   };
    //   var url =
    //     (self.getApp().serviceURL || "") + "/api/v1/group_project?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
    //   $.ajax({
    //     url: url,
    //     type: "GET",
    //     dataType: "json",
    //     success: function (response) {
    //       callback(response.objects);
    //     },
    //     error: function () {
    //       callback();
    //     },
    //   });
    // },
    // selectize_group: function () {
    //   var self = this;
    //   var count = 0;
    //   var $select = self.$el.find("#group_project_id").selectize({
    //     maxItems: 1,
    //     valueField: "id",
    //     labelField: "name",
    //     searchField: ["name","name_for_search"],
    //     preload: true,
    //     placeholder: 'Chọn Nhóm dự án',
    //     selectOnTab: true,

    //     load: function (query, callback) {
    //       self.load_group(query, callback);
    //     },
    //     onItemAdd: function (value, $item) {
    //       self.filterObj['group_project_id'] = value;
    //       self.reloadCollection();
    //     },
    //     onItemRemove: function () {
    //       delete self.filterObj['group_project_id'];
    //       self.reloadCollection();
    //     }
    //   });
    // },
  });
});
