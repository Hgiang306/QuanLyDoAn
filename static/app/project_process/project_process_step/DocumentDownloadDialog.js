define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/document_download_dialog.html');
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
        collectionName: "document_file",
        pathCollectionName: "document_file",
        filterObj: {},
        tools: [
        ],
        uiControl: {
            extra_params: {},
            pagination: {
                pageSize: 10,
                page: 1
            },
            orderBy: [
                { field: "name", direction: "asc" }
            ],
            fields: [
                { field: "stt", label: "#", width: 30 },
                {
                    field: "name", 
                    label: "Tên tệp",
                    template: function (rowData) {
                        return `<a href="${rowData.url}" class="text-primary text-center">${rowData.name}</a>`;
                    },
                    width: 200,
                },
                // {
                //     field: "command", label: `<div class="text-center">Tải</div>`, width: 50,
                //     command: [
                //         {
                //             "label": function () {
                //                 return `<div class="text-center">
                //                     <mat-icon _ngcontent-tba-c324="" role="img" svgicon="icon-plus-2"
                //                         class="mat-icon notranslate mat-icon-no-color" aria-hidden="true">
                //                         <svg class="text-white" xmlns="http://www.w3.org/2000/svg" width="100%"
                //                             height="100%" viewBox="0 0 24 24" fit=""
                //                             preserveAspectRatio="xMidYMid meet" focusable="false">
                //                             <use
                //                                 href="${static_url}/vendor/coreui-icons/sprites/free.svg#cil-arrow-thick-to-bottom">
                //                             </use>
                //                         </svg>
                //                     </mat-icon>
                //             <\div>`;
                //             },
                //             "action": function (params) {
                //                 let file_id =params?.rowData?.id;
                //                 var token = getCookie("TOKEN-R-USER");
                //                 if (!token) {
                //                     return false;
                //                 }
                //                 var url = "/admin/api/v1/download_file/" + file_id + "?user_token=" + token;
                //                 window.open(url, "_blank");
                //                 // let file_url = params?.rowData?.production_file_url.replace("/static/", static_url + "/");
                //                 // return window.open(file_url, '_blank')
                //             },
                //             "class": function (params) {
                //                 return "btn-info btn-sm";
                //             }

                //         },
                //     ],

                // },
            ],
            // onRowClick: function (event) {
            //     let file_id = event.rowId
            //     var dialogView = new ModifyFileDialogView({
            //         viewData: { "file_id": file_id }
            //     })
            //     dialogView.on("save_productionfile", function (event) {
            //         let release_id = self.viewData?.release_id;
            //         if (!!release_id) {
            //             self.fetchDownloadItem(release_id);
            //         }
            //     });
            //     dialogView.dialog({ "size": "large" });
            //     // this.getApp().getRouter().navigate(path);
            //     this.close();
            // }
        },
        render: function () {
            var self = this;
            self.handleReloadCollection = Date.now();
            self.document_id = self.viewData?.document_id;
            self.filterObj = {};
            let danhmuc_title = 'Quản lý tải tệp';
            self.$el.find('#title_collection').html(danhmuc_title);
            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Nhập nội dung tìm kiếm theo tên:" });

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
            // self.$el.find(".download_zip").unbind("click").bind("click", function () {
            //     let project_id = self.viewData?.project_id;
            //     var token = getCookie("TOKEN-R-USER");
            //     if (!token) {
            //         return false;
            //     }
            //     var url = "/admin/api/v1/project_download_zip/" + project_id + "?user_token=" + token;
            //     window.open(url, "_blank");
            //     self.close();
            // });
            return this;
        },
        registerEvents: function () {
            var self = this;

            self.$el.find('#clear_filter').unbind("click").bind("click", function () {
                self.$el.find("#grid_search input").val('');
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
            if (!!self.document_id) {
                obj["$and"].push({
                    "document_id": { "$eq": self.document_id }
                })
            }
            var search_name = self.$el.find("#grid_search input").val().trim();
            if (!!search_name) {
                obj["$and"].push({
                    "$or": [
                        { "name": { "$likeI": self.getApp().convert_khongdau(search_name) } },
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
        // download_file: function (file_id = null) {
        //     var self = this;
        //     if (!file_id) {
        //         return false;
        //     }
        //     var token = getCookie("TOKEN-R-USER");
        //     if (!token) {
        //         return false;
        //     }
        //     let path = self.getApp().serviceURL + self.urlPrefix + "download_file/" + file_id + "?user_token="+ token;
        //     $.ajax({
        //         url: path,
        //         type:"GET",
        //         headers: {
        //             'content-type': 'application/json'
        //         },
        //         beforeSend: function () {
        //             self.getApp().showloading();
        //         },
        //         complete: function () {
        //             self.getApp().hideloading();
        //         },
        //         dataType: 'json',
        //         success: function (response) {

        //         },
        //         error: function (request, textStatus, errorThrown) {
        //             try {
        //                 self.getApp().notify($.parseJSON(request.responseJSON).error_message);
        //             } catch (err) {
        //                 self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
        //             }
        //         }
        //     });
        // },

    });
});