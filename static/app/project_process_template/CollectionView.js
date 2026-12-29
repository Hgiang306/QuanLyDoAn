define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html');
    var schema = require('json!schema/ProjectProcessTemplateSchema.json');

    var nums_per_page_lst = require('json!app/constant/nums_per_page.json');
    var TemplateHelper = require("app/common/TemplateHelper");
    // var MenuView = require('app/admin/project/MenuView');

    var CustomCollection = Backbone.Collection.extend({
        _super: Backbone.Collection,
        page: null,
        totalPages: null,
        numRows: null,
        filters: null,

        parse: function (response) {
            $('.num_results').html('Tổng:  ' + response.num_results);

            this.page = response.page;
            this.numRows = response.num_results;
            this.totalPages = response.total_pages;
            return response.objects;
        },
    });
    // var ProcessDialogView = require('app/admin/project_process/ProcessDialogView');

    return Gonrin.CollectionView.extend({
        initModel: function (modelData) {
            this.collection = new CustomCollection(Gonrin.Model);
            var serviceURL = this.getApp().serviceURL !== null ? this.getApp().serviceURL : "";
            this.collection.url = serviceURL + this.urlPrefix + this.collectionName;
        },
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process_template",
        pathCollectionName: "project_process_template",
        datatableClass: "table table-mobile table-hover",
        filterObj: {},
        tools: [],
        uiControl: {
            extra_params: {},
            pagination: {
                pageSize: 10,
                page: 1
            },
            fields: [
                { field: "stt", label: "#", width: 30 },
                {
                    field: "code", label: gonrinApp().translate("Code"), width: 120
                },
                {
                    field: "name", label: gonrinApp().translate("Name"), width: 350
                },
                {
                    field: "count_steps", width: 90,
                    label: `<div class="text-center">Count Step</div>`,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.count_steps) {
                            return `<div class="text-center">${rowData?.count_steps}</div>`;
                        }
                        return '';
                    },
                },
                {
                    field: "active",
                    label: `<div class="text-center">Status</div>`,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.active) {
                            return '<div class="text-success text-center">Hoạt động</div>';
                        }
                        return '<div class="text-danger text-center">Không hoạt động</div>';
                    },
                    width: 100
                },

            ],
            onRowClick: function (event) {
                if (event.rowId) {
                    var path = this.collectionName + '/model?id=' + event.rowId;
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
                        "Display  " + fromRow + "-" + toRow + "/" + totalRows + " records"
                    );
            },
            // refresh: true,
        },
        render: function () {
            var self = this;
            self.handleReloadCollection = Date.now();
            // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");
            self.$el.find("#grid_search").val("");
            self.$el.find("#grid_search").attr({ "placeholder": "Nhập nội dung tìm kiếm" });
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

            this.applyBindings();

            this.registerEvents();
            return this;
        },
        registerEvents: function () {
            var self = this;
            // self.selectize_organization();
            // self.selectize_contract();
            // self.selectize_group();
            // self.selectize_member();
            // 
            self.$el.find('#btn_create').click(function () {
                var path = self.collectionName + '/model';
                self.getApp().getRouter().navigate(path);
            });
            self.$el.find('#btn_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#btn_clear_filter').click(function () {
                self.$el.find("#grid_search").val('');
                // self.$el.find("#organization_id")[0].selectize.clear();
                // self.$el.find("#group_id")[0].selectize.clear();
                // self.$el.find("#member_id")[0].selectize.clear();
                // self.$el.find('input')[0].selectize.clear();
                self.uiControl.extra_params = {};
                self.filterObj = {};
                self.reloadCollection();
            });

            self.$el.find('#nums_per_page').combobox({
                textField: "text",
                valueField: "value",
                dataSource: nums_per_page_lst,
                value: "10"
            });
            self.$el.find('#nums_per_page').on('change.gonrin', function (event) {
                self.uiControl.pagination.page = 1;
                self.uiControl.pagination.pageSize = event.value;
                self.reloadCollection();
                self.$el.find("#grid_search").focus().select();
            });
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
            var search_name = self.$el.find("#grid_search").val().trim();
            if (!!search_name) {
                obj["$and"].push({
                    "name_for_search": { "$likeI": self.getApp().convert_khongdau(search_name) }
                })
            }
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
        fillFilterObj: function () {
            var self = this;
            let project_coll_options_stringtify = storejs.get('PROJECT_COLL_OPTIONS');
            console.log('project_coll_options_stringtify=========', project_coll_options_stringtify);
            let project_coll_options = JSON.parse(project_coll_options_stringtify);
            self.uiControl.filters = project_coll_options['filters'];
            self.uiControl.orderBy = project_coll_options['orderBy'];
            self.uiControl.pagination = project_coll_options['pagination'];

            // if (!!project_coll_options['pagination']) {
            //     if (!!project_coll_options['pagination']['pageSize']) {
            //         self.$el.find('#nums_per_page').data("gonrin").setValue(project_coll_options['pagination']['pageSize']);
            //     }
            // }
            if (!!project_coll_options['filters'] && !!project_coll_options['filters']['$and']) {
                for (let i = 0, len = project_coll_options['filters']['$and'].length; i < len; i++) {
                    const element = project_coll_options['filters']['$and'][i];
                    // if (!!element['ngay_tiepnhan'] && !!element['ngay_tiepnhan']['$gte']) {
                    //     self.$el.find('#tu_ngay').data("gonrin").setValue(element['ngay_tiepnhan']['$gte']);
                    //     continue;
                    // }
                    // if (!!element['ngay_tiepnhan'] && !!element['ngay_tiepnhan']['$lt']) {
                    //     self.$el.find('#den_ngay').data("gonrin").setValue(element['ngay_tiepnhan']['$lt']);
                    //     continue;
                    // }
                    if (!!element['trang_thai']) {
                        self.$el.find('#trang_thai').data("gonrin").setValue(element['trang_thai']['$eq']);
                        continue;
                    }
                    // if (!!element['name_for_search']) {
                    //     self.$el.find("#grid_search").val(element['name_for_search']['$likeI']);
                    //     continue;
                    // }
                }
            }
        },
    });
});