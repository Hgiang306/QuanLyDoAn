define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/process_collection.html');
    var schema = require('json!schema/ProjectProcessSchema.json');

    // var CategorySelectView = require("app/view/item_category/SelectView");
    // var CustomFilterView = require('app/bases/CustomFilterView');
    var nums_per_page_lst = require('json!app/constant/nums_per_page.json');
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

    return Gonrin.CollectionDialogView.extend({
        initModel: function (modelData) {
            this.collection = new CustomCollection(Gonrin.Model);
            var serviceURL = this.getApp().serviceURL !== null ? this.getApp().serviceURL : "";
            this.collection.url = serviceURL + this.urlPrefix + this.collectionName;
        },
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process",
        pathCollectionName: "project_process",
        filterObj: {},
        tools: [

        ],
        uiControl: {
            extra_params: {},
            pagination: {
                pageSize: 10,
                page: 1
            },
            fields: [
                { field: "stt", label: "#", width: 30 },
                {
                    field: "project_name", label: "Dự án",
                    width: 350
                },
                {
                    field: "version",
                    label: "Phiên bản",
                    template: function (rowData) {
                        if (!!rowData && !!rowData?.version) {
                            return 'Phiên bản: ' + rowData.version;
                        }
                        return '';
                    },
                    width: 100
                },
                {
                    field: "active",
                    label: `<div class="text-center">Trạng thái</div>`,
                    template: function (rowData) {
                        if (!!rowData && !!rowData.active) {
                            return '<div class="text-success text-center">Hoạt động</div>';
                        }
                        return '<div class="text-danger text-center">Không hoạt động</div>';
                    },
                    width: 150
                },
                {
                    field: "command",
                    label: `<div class="text-center">Cài đặt</div>`,
                    width: 100,
                    command: [
                        {
                            "label": `<div class="text-white">Duyệt</div>`,
                            "action": function (params) {
                                this.set_active(params.rowData.id)
                            },
                            "class": function (params) {
                                if (!!params && !params.rowData.active) {
                                    return "btn-success btn-sm";
                                }
                                return "btn-default btn-sm mr-2";
                            }

                        },
                        {
                            "label": `<div class="text-white">Tắt</div>`,
                            "action": function (params) {
                                this.set_deactive(params.rowData.id)
                            },
                            "class": function (params) {
                                if (!!params.rowData && !!params.rowData.active) {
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
                    let model_id = '';
                    if (!!this.viewData?.project_id) {
                        model_id = '&project_id=' + this.viewData?.project_id;
                    }
                    var path = this.pathCollectionName + '/model?id=' + event.rowId + model_id;
                    this.getApp().getRouter().navigate(path);
                    this.close();
                }
            }
        },
        render: function () {
            var self = this;
            self.handleReloadCollection = Date.now();
            if (!self.viewData?.project_id) {
                self.$el.html("Không có dự án");
                return false;
                self.close()
            }
            // self.org_type = 1;
            self.$el.find('#title_collection').html("Danh mục Phiên bản Quy Trình");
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

            this.registerEvents();

            // let tnhs_options_stringtify = storejs.get('TNHS_OPTIONS');
            // if (!!tnhs_options_stringtify) {
            //     self.fillFilterObj();
            // }

            this.applyBindings();
            self.$el.find("#grid_search input").focus();
            return this;
        },
        registerEvents: function () {
            var self = this;
            // self.selectize_organization();
            // self.selectize_contract();
            // self.selectize_group();
            // self.selectize_member();
            // self.$el.find('#create').click(function () {
            //     var path = self.collectionName + '/model';
            //     self.getApp().getRouter().navigate(path);
            // });
            self.$el.find("#create_process").unbind("click").bind("click", function () {
                var path = self.collectionName + '/model';
                if (!!self.viewData?.project_id) {
                    path = path + '?project_id=' + self.viewData.project_id;
                }
                self.getApp().getRouter().navigate(path);
                self.close();
            });
            self.$el.find('#button_refresh').click(function () {
                self.reloadCollection();
            });
            self.$el.find('#clear_filter').click(function () {
                self.$el.find("#grid_search input").val('');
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
                self.$el.find("#grid_search input").focus().select();
            });
            self.uiControl.filters = self.getFilterObj();
        },
        reloadCollection: function () {
            var self = this;
            if (Date.now() - self.handleReloadCollection > 300) {
                setTimeout(() => {
                    self.uiControl.filters = self.getFilterObj();
                    var search_name = self.$el.find("#grid_search input").val().trim();
                    if (!!search_name) {
                        self.uiControl.extra_params["search_name"] = self.getApp().convert_khongdau(search_name);
                    } else {
                        delete self.uiControl.extra_params["search_name"];
                    }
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
            if (!!self.viewData?.project_id) {
                obj["$and"].push({
                    "project_id": { "$eq": self.viewData.project_id }
                })
            }
            // var search_name = self.$el.find("#grid_search input").val().trim();
            // if (!!search_name) {
            //     obj["$and"].push({
            //         "version": { "$likeI": search_name }
            //     })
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
        set_active: function (id = null) {
            var self = this;
            console.log('id', id);
            self.change_process_active(id, 1)
        },
        set_deactive: function (id = null) {
            var self = this;
            console.log('id', id);
            self.change_process_active(id, 0)
        },
        change_process_active: function (project_process_id = null, active = 1) {
            var self = this;
            if (!project_process_id) {
                return false;
            }
            let data = JSON.stringify({
                active: active
            });
            let path = self.getApp().serviceURL + self.urlPrefix + "change_status_project_process/"
                + project_process_id;

            $.ajax({
                url: path,
                type: 'POST',
                data: data,
                headers: {
                    'content-type': 'application/json'
                },
                dataType: 'json',
                success: function (response) {
                    // console.log('response_success', response, response.id);
                    console.log('response_success');
                    self.reloadCollection();
                    // id ="eed87c48-8f69-4736-9ed0-d4a49334ce87"
                    // let o_item = document.querySelector(self.diagram_container).querySelector(
                    //     self.diagram_canvas).querySelector(`[data-uuid="${temp_id}"]`);
                    // console.log('o_item===', o_item);
                    // let option = { "data-uuid": response.id };
                    // self.$el.find(self.diagram_container).data('gonrin').dg_update_element(
                    //     o_item, option, self.innerTaskHtml(response));
                },
                error: function (request, textStatus, errorThrown) {
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        }
    });

});