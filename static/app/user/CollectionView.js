define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var Helper = require("app/common/Helper");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Pagination = require("app/common/Pagination");

  var template = require("text!./tpl/collection.html");
  var schema = {
    id: {
      type: "string",
      primary: true,
    },
    display_name: {
      type: "string",
      length: 255,
    },
    phone: {
      type: "string",
      length: 20,
    },
    email: {
      type: "string",
      length: 200,
    },
    avatar_url: {
      type: "string",
      length: 255,
    },
    gender: {
      type: "string",
      length: 20,
    },
    birthday: {
      type: "string",
      length: null,
    },
    address: {
      type: "string",
      length: 255,
    },
    address_district: {
      type: "string",
      length: 255,
    },
    address_city: {
      type: "string",
      length: 255,
    },
    address_country: {
      type: "string",
      length: 100,
    },
    role: {
      type: "string",
    },
    status: {
      type: "string",
    },
    created_at: {
      type: "number",
    },
  };

  return Gonrin.View.extend({
    template: template,
    modelSchema: schema,
    tools: null,
    paging: null,
    uiControl: {
      fields: [],
    },
    initialize: function () {
      loader.show();
    },
    render: function () {
      const self = this;
      self.applyBindings();
      // self.registerEvents();

      this.loadGridData();

      this.paging = new Pagination({
        el: self.$el.find("#paging-space"),
      });
      this.paging.model.set("page_size", 25);
      this.paging.render();
      this.paging.on("change", function (data) {
        var options = {
          limit: data.page_size,
          skip: data.skip,
          page: data.page,
          page_size: data.page_size,
        };
        self.loadGridData({}, options);
      });
    },

    loadGridData: function (
      filters = {},
      options = { page: 1, page_size: 25 }
    ) {
      const self = this;
      var sortBy = [{ created_at: "desc" }];
      var query = {
        page: options.page,
        results_per_page: options.page_size,
      };
      Object.keys(filters).forEach((key, index) => {
        query[key] = filters[key];
      });

      loader.show();
      $.ajax({
        url: self.getApp().serviceURL + "/api/v1/user_tenant_relation/get",
        data: query,
        type: "GET",
        success: function (response) {
          loader.hide();
          if (response && response.total != null) {
            self.paging.model.set("total", response.total);
          }
          let dataSource = response.objects;
          self.$el.find("#grid").grid({
            primaryField: "id",
            paginationMode: null,
            datatableClass: "table table-padded",
            selectedTrClass: "bg-default",
            fields: [
              {
                field: "display_name",
                label: "Tên thành viên",
                template: function (rowData) {
                  return `<div style="min-width: 135px;">${rowData.display_name}</div>`;
                },
              },
              {
                field: "phone",
                label: "Số điện thoại",
                template: function (rowData) {
                  return `<div style="min-width: 133px;"><a href="tel:${
                    rowData.phone
                  }">${TemplateHelper.phoneFormat(
                    rowData.phone ? rowData.phone : ""
                  )}</a></div>`;
                },
              },
              {
                field: "email",
                label: "Email",
                template: function (rowData) {
                  return `<div style="min-width: 150px;">${
                    rowData.email ? rowData.email : ""
                  }</div>`;
                },
              },
              {
                field: "role",
                label: "Vai trò",
                template: function (rowData) {
                  if (rowData.role) {
                    if (rowData.role === "admin") {
                      return `<div>Quản trị viên</div>`;
                    } else {
                      return `<div>Thành viên</div>`;
                    }
                  } else {
                    return `<div>Thành viên</div>`;
                  }
                },
              },
              {
                field: "status",
                label: "&nbsp",
                width: "60",
                template: function (rowData) {
                  if (rowData.status == "active") {
                    return `<div class="text-success text-center"><i class="fa fa-check"></i></div>`;
                  } else {
                    return `<div class="text-danger text-center"><i class="fa fa-times"></i></div>`;
                  }
                },
              },
              // {
              //     field: "command",
              //     label: " ",
              //     width: "50px",
              //     command: [{
              //         "label": `<i class="fas fa-edit" style='color: #2196F3; font-size:18px;'></i>`,
              //         "action": function (params, args) {
              //             var rowData = params.rowData;
              //             if (rowData.id) {
              //                 var path = this.collectionName + '/model?id=' + rowData.id;
              //                 this.getApp().getRouter().navigate(path);
              //             }
              //         },
              //         "args": {},
              //         "class": "btn p-0 ml-2 mr-2 bg-transparent"
              //     }],
              // }
            ],
            refresh: true,
            dataSource: dataSource,
          });
        },
      });
    },
  });
});
