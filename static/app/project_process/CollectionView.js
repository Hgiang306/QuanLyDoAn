define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/collection.html');
    var schema = require('json!schema/ProjectSchema.json');

    var nums_per_page_lst = require('json!app/constant/nums_per_page.json');
    var MenuView = require('app/admin/project/MenuView');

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
    var ProcessDialogView = require('app/admin/project_process/ProcessDialogView');

    return Gonrin.CollectionView.extend({
        initModel: function (modelData) {
            this.collection = new CustomCollection(Gonrin.Model);
            var serviceURL = this.getApp().serviceURL !== null ? this.getApp().serviceURL : "";
            this.collection.url = serviceURL + this.urlPrefix + this.collectionName;
        },
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process_collection",
        pathCollectionName: "project_process",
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
                    field: "name", label: "Dự án", width: 600
                },
                {
                    field: "count_steps", label: "SL Bước", width: 90,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.count_steps) {
                            return `<div class="text-center">${rowData?.count_steps}</div>`;
                        }
                        return '';
                    },
                },
                {
                    field: "project_process_count",
                    label: `<div class="text-center">Quy Trình</div>`,
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.project_process_count) {
                            return '<div class="text-success text-center">' +
                                rowData.project_process_count + '</div>';
                        }
                        return '';
                    },
                    width: 120
                },
                {
                    field: "status",
                    label: `<div class="text-center">Trạng thái</div>`,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.status) {
                            return '<div class="text-success text-center">Hoạt động</div>';
                        }
                        return '<div class="text-danger text-center">Không hoạt động</div>';
                    },
                    width: 100
                },
                {
                    field: "command",
                    label: `<div class="text-center">Khóa Quy Trình</div>`,
                    width: 120,
                    command: [
                        {
                            "label": `<div class="text-white">Mở</div>`,
                            "action": function (params) {
                                this.deactive_process_active(params.rowData.id, 1)
                            },
                            "class": function (params) {
                                if (!!params.rowData && !params.rowData.project_process_active_count 
                                    && !!params.rowData.project_process_count) {
                                    return "btn-success btn-sm";
                                }
                                return "btn-default btn-sm mr-2";
                            }

                        },
                        {
                            "label": `<div class="text-white">Khóa</div>`,
                            "action": function (params) {
                                this.deactive_process_active(params.rowData.id , 0)
                            },
                            "class": function (params) {
                                if (!!params.rowData && !!params.rowData.project_process_count && 
                                    !!params.rowData.project_process_active_count) {
                                    return "btn-warning btn-sm";
                                }
                                return "btn-default btn-sm ";
                            }

                        },
                    ],
                },
            ],
            onRowClick: function (event) {
                if (event.rowId) {
                    var processDialogView = new ProcessDialogView({
                        viewData: { "project_id": event.rowId }
                    });
                    processDialogView.dialog();
                }
            },
            selectedTrClass: "",
        },
        render: function () {
            var self = this;
            self.handleReloadCollection = Date.now();
            self.$el.find('#title_collection').html("Danh mục Quy Trình Dự Án");
            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Nhập nội dung tìm kiếm" });
            let $textEl = self.$el.find("#grid_search input");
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
        registerMenu:function(){
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("project_id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            
        },
        registerEvents: function () {
            var self = this;
            self.selectize_organization();
            self.selectize_contract();
            self.selectize_group();
            self.selectize_member();
            // 
            self.$el.find("#process_collection").unbind("click").bind("click", function () {
                var processDialogView = new ProcessDialogView({
                    // viewData: { "id": event.rowId }
                });
                processDialogView.dialog();
            });
            self.$el.find('#create').click(function () {
                var path = self.collectionName + '/model';
                self.getApp().getRouter().navigate(path);
            });
            self.$el.find('#button_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#clear_filter').click(function () {
                self.$el.find("#grid_search input").val('');
                self.$el.find("#organization_id")[0].selectize.clear();
                self.$el.find("#group_id")[0].selectize.clear();
                self.$el.find("#member_id")[0].selectize.clear();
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
                self.$el.find("#grid_search input").focus().select();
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
            var search_name = self.$el.find("#grid_search input").val().trim();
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
        deactive_process_active: function (project_id = null, active_process = 1) {
            var self = this;
            if (!project_id) {
                return false;
            }
            let data = JSON.stringify({
                project_id: project_id,
                active_process: active_process
            });
            let path = self.getApp().serviceURL + self.urlPrefix + "deactive_project_process/"
                + project_id;

            $.ajax({
                url: path,
                type: 'POST',
                data: data,
                headers: {
                    'content-type': 'application/json'
                },
                dataType: 'json',
                success: function (response) {
                    console.log('response_success');
                    self.reloadCollection();
                },
                error: function (request, textStatus, errorThrown) {
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        load_organization: function (query = '', callback) {
            var self = this;
            // let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/organization?results_per_page=12" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_organization: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#organization_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: [],
                preload: true,
                placeholder: 'Chọn Nhà thầu',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_organization(query, callback);
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['contractor_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['contractor_id'];
                    self.reloadCollection();
                }
            });
        },
        load_contract: function (query = '', callback) {
            var self = this;
            let currUserId = self.getApp().currentUser?.id;

            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/contract?results_per_page=12" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_contract: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#contract_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Hợp đồng',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_contract(query, callback);
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['contract_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['contract_id'];
                    self.reloadCollection();
                }
            });
        },
        load_group: function (query = '', callback) {
            var self = this;
            // let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/group_project?results_per_page=12" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_group: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#group_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: [],
                preload: true,
                placeholder: 'Chọn Nhóm dự án',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_group(query, callback);
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['group_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['group_id'];
                    self.reloadCollection();
                }
            });
        },
        load_member: function (query = '', callback) {
            var self = this;
            // let currUserId = self.getApp().currentUser?.id;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=12" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_member: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#member_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: [],
                preload: true,
                placeholder: 'Chọn Thành viên',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_member(query, callback);
                },
                onItemAdd: function (value, $item) {
                    console.log('self.uiControl.extra_params==========', self.uiControl.extra_params);
                    self.uiControl.extra_params['member_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.uiControl.extra_params['member_id'];
                    self.reloadCollection();
                }
            });
        },
    });

});