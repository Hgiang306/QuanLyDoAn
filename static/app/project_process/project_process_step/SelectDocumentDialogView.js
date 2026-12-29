define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/select_document_dialog.html');
    var schema = require('json!schema/ProductionFileSchema.json');
    var nums_per_page_lst = require('json!app/constant/nums_per_page.json');
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');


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
        collectionName: "document_add_to_step",
        pathCollectionName: "document",
        filterObj: {},
        tools: [
            {
                name: "creat",
                type: "button",
                buttonClass: "btn btn-primary width-sm ml-1",
                label: "Thêm tài liệu mới",
                command: function () {
                    var self = this;
                    let project_id = self.viewData.project_id;
                    let path = self.pathCollectionName + "/model?project_id=" + project_id;
                    self.getApp().getRouter().navigate(path);
                    self.close()
                },
            },
        ],
        uiControl: {
            extra_params: {},
            selectionMode: "multiple",
            pagination: {
                pageSize: 10,
                page: 1
            },
            orderBy: [
                { field: "title", direction: "asc" }
            ],
            fields: [
                { field: "stt", label: "#", width: 30 },
                {
                    field: "title", label: "Tên tài liệu",
                    width: 200
                },
                {
                    field: "list_step_id",
                    label: `<div class="text-center">Đã thêm</div>`,
                    template: function (rowData) {
                        var self = this;
                        var list_step_id = rowData.list_step_id
                        var project_process_step_id = self.viewData.project_process_step_id
                        if (rowData.list_step_id.length == 0) {
                           return ""
                        } else {
                            if (list_step_id.includes(project_process_step_id)) {
                                return `<div class="text-center">
                                <mat-icon _ngcontent-tba-c324="" role="img" svgicon="icon-plus-2"
                                                    class="mat-icon notranslate mat-icon-no-color" aria-hidden="true">
                                                    <svg class="text-success" xmlns="http://www.w3.org/2000/svg" width="100%"
                                                        height="100%" viewBox="0 0 24 24" fit=""
                                                        preserveAspectRatio="xMidYMid meet" focusable="false">
                                                        <use
                                                            href="${static_url}/vendor/coreui-icons/sprites/free.svg#cil-check">
                                                        </use>
                                                    </svg>
                                                </mat-icon>
                                </div>`
                            }
                            return ""
                        }
                    },
                    width: 20
                },
                
            ],
            // onRowClick: function (event) {
            //     let document_id = event.rowId
            //     this.saveDocument(document_id)
            //     this.close();
            // },
            selectedTrClass: "bg-warning",
        },
        render: function () {
            var self = this;
            var viewData = self.viewData
            self.handleReloadCollection = Date.now();
            self.project_id = self.viewData?.project_id;
            self.filterObj ={};
            let danhmuc_title = 'Danh sách tài liệu dự án dự án: ' + self.viewData.project_name;
            self.$el.find('#title_collection').html(danhmuc_title);
            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Tìm kiếm theo tên" });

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

            this.applyBindings();
            self.$el.find("#grid_search input").focus();
            return this;
        },
        registerEvents: function () {
            var self = this;

            self.$el.find('#clear_filter').unbind("click").bind("click", function () {
                self.$el.find("#grid_search input").val('');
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

            self.$el.find('#add_document').click(function () {
                if (!!self.getCollectionElement()) {
                    var selectedItems = self.getCollectionElement().data('gonrin').getSelectedItems();
                    var project_process_step_id = self.viewData.project_process_step_id
                    console.log(selectedItems);
                    var ids = [];
                    for (let i = 0; i < selectedItems.length; i++) {
                        ids.push(selectedItems[i].id);
                    }

                    gonrin.dialog.confirm("Thêm tất cả tài liệu đã chọn?", function (result) {
                        if (result) {
                            self.getApp().showloading();
                            $.ajax({
                                // url: self.serviceURL + '/user/current_user',
                                
                                url: self.getApp().serviceURL + '/api/v1/document_project_process_step/post',
                                type: 'post',
                                dataType: "json",
                                data: JSON.stringify({
                                    document_id: ids,
                                    project_process_step_id: project_process_step_id
                                }),
                                headers: {
                                    'content-type': 'application/json'
                                },
                                success: function (data) {
                                    self.getApp().hideloading();
                                    self.getApp().notify({ message: 'Thêm tài liệu thành công' }, { type: "success" });
                                    self.getApp().router.refresh();
                                    self.close()
                                },
                                error: function (XMLHttpRequest, textStatus, errorThrown) {
                                    self.getApp().hideloading();
                                }
                            });
                        }
                    })
                }
            });
            


            self.uiControl.filters = self.getFilterObj();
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
            if (!!self.project_id) {
                obj["$and"].push({
                    "project_id": { "$eq": self.project_id }
                })
            }
            var search_name = self.$el.find("#grid_search input").val().trim();
            if (!!search_name) {
                obj["$and"].push({
                    "$or": [
                        { "title_for_search": { "$likeI": self.getApp().convert_khongdau(search_name) } },
                    ]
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
        saveDocument: function(document_id) {
            var self = this
            var project_process_step_id = self.viewData.project_process_step_id
            var url = (self.getApp().serviceURL || "") + '/api/v1/document_project_process_step/post'
            console.log(url);
            let data = JSON.stringify({
                document_id: document_id,
                project_process_step_id: project_process_step_id
            })
            $.ajax({
                url: url,
                type: "POST",
                data: data,
                dataType: "json",
                success: function (response) {
                    self.getApp().notify({ message: 'Thêm tài liệu thành công' }, { type: "success" });
                },
                error: function () {
                    self.getApp().notify({ message: 'Thêm tài liệu không thành công' }, { type: "danger" });
                },
            });
        }
    });
});