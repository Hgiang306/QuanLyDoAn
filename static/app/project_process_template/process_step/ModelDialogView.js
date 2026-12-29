define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/add_dialog.html'),
        schema = require('json!schema/ProcessStepSchema.json');
    var Helper = require("app/common/Helper");
    var list_priority = require('json!app/constant/TaskPriorities.json');
    var list_type = [
        {
            "value": 1,
            "text": "Chính",
            "elem": "Story"
        }, {
            "value": 2,
            "text": "Chi tiết",
            "elem": "Issue"
        }
    ]
    var list_status = require('json!app/constant/TaskStatus.json');

    // var TaskCommentView = require('app/admin/project_process/project_process_step/CommentView');
    // var SelectDocumentDialogView = require('app/admin/project_process/project_process_step/SelectDocumentDialogView')

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "process_step",
        pathCollectionName: "process_step",
        subCollectionName: "document_project_process_step",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "code": "Mã bước tiến hành",
                "name": "Tên bước tiến hành",
                "start_time": "Thời gian bắt đầu"
            }
            let notify_value = '';
            self.$el.find('.is-valid').removeClass('is-valid');
            self.$el.find('.is-invalid').removeClass('is-invalid');
            for (var i = 0; i < Object.keys(keys).length; i++) {
                var key = Object.keys(keys)[i];
                if (!self.model.get(key)) {
                    notify_value = notify_value + keys[key] + ', ';
                    self.$el.find('#' + key).addClass('is-invalid');
                    // if (key === 'donvi_baocao_id') {
                    //     self.$el.find('#' + key).parent().find('.form-control').addClass('is-invalid');
                    // }
                    return_value = false;
                } else {
                    self.$el.find('#' + key).addClass('is-valid');
                }
            }
            if (!return_value) {
                self.getApp().notify("Xin mời điền " + notify_value, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.$el.html("Lỗi xảy ra");
                self.close();
                return false;
            }
            var step_id = viewData?.id;
            if (step_id) {
                //progresbar quay quay
                this.model.set('id', step_id);
                this.model.fetch({
                    success: function (data) {
                        self.registerEvents();
                        self.applyBindings();
                        self.selectizeStatusTypePriority();
                        self.disabled_row();
                        // self.renderComment(step_id);
                        // self.renderDocument(step_id)
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                self.$el.find('#delete').hide();
                if (!!viewData?.status) {
                    self.model.set("status", viewData?.status);
                }
                let currUserId = self.getApp().currentUser?.id;
                self.model.set({
                    "project_process_template_id": viewData?.project_process_template_id,
                    "creator_id": currUserId,
                    "verifier_id": currUserId,
                    "verifier": {
                        "id": currUserId,
                        "name": self.getApp().currentUser?.name
                    }

                });
                self.registerEvents();
                self.applyBindings();
                self.selectizeStatusTypePriority();
                self.disabled_row();
            }
        },
        registerEvents: function () {
            var self = this;

            let start_time_el = self.$el.find("#start_time");
            start_time_el.datepicker({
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
                    self.model.set("start_time", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },

            });
            if (!!self.model.get("start_time")) {
                start_time_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("start_time")) * 1000))
            }

            let end_time_el = self.$el.find("#end_time");
            end_time_el.datepicker({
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
                    self.model.set("end_time", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },

            });
            if (!!self.model.get("end_time")) {
                end_time_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("end_time")) * 1000))
            }


            self.$el.find("#btn_save").unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find('#btn_close').unbind("click").bind("click", function () {
                self.close();
            });
            self.$el.find("#btn_delete").unbind("click").bind("click", function () {
                self.model.destroy({
                    success: function (model, response) {
                        self.getApp().notify('Xoá dữ liệu thành công');
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                    },
                    error: function (model, xhr, options) {
                        self.getApp().notify('Xoá dữ liệu không thành công!');
                    }
                });
            });
            // self.$el.find("#select_document").unbind("click").bind("click", function () {
            //     let project_id = self.model.get('project_id')
            //     let project_name = self.model.get('project_name')
            //     var dialogView = new SelectDocumentDialogView({
            //         viewData: {
            //             "project_id": project_id,
            //             "project_name": project_name,
            //             "project_process_step_id": self.viewData.id
            //         },

            //     })
            //     // self.eventCreateProductionFile(dialogView);
            //     dialogView.dialog({ "size": "large" });
            //     self.close()
            // });
            self.selectize_parent_step();
            // self.selectizeAssignee();
            // self.selectize_verifier();
        },

        disabled_row: function () {
            var self = this
            self.$el.find('#verifier_id').attr({ "disabled": "true" });
            self.$el.find('#assignee_id').attr({ "disabled": "true" });
        },

        saveModel: function () {
            var self = this;

            self.model.unset('project_name');
            self.model.unset('parent_process_step_name');
            self.model.unset('parent_process_step_name_for_search');

            if (!self.validateData()) {
                return false;
            }

            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    self.trigger("saveTask", response);
                    self.close();
                    // self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });
                }
            });
        },
        // uploadFile: function (target) {
        //     document.getElementById("file-name").innerHTML = target.files[0].name;
        // },
        selectizeStatusTypePriority: function (target) {
            var self = this;
            var $select = self.$el.find("#status").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Chọn Trạng thái',
                selectOnTab: true,
                options: list_status,
                render: {
                    item: function (item, escape) {
                        let html = `<span style="margin-right: 0.3rem;">
                        <img src="${static_url}/images/task/status/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/status/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }

                },
                onItemAdd: function (value, $item) {
                    if (value == 1 || value == 2 || value == 5) {
                        self.model.set({
                            "in_progress_time": null,
                            "done_time": null
                        });
                    } else if (value == 3) {
                        self.model.set({
                            "in_progress_time": (Date.now() / 1000)
                        });
                    } else if (value == 4) {
                        self.model.set({
                            "done_time": (Date.now() / 1000)
                        });
                    }

                },
                onItemRemove: function () {
                }
            });
            self.$el.find("#priority").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Chọn Trạng thái',
                selectOnTab: true,
                options: list_priority,
                render: {
                    item: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/priorities/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/priorities/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }
                },
            });
            self.$el.find("#task_type").selectize({
                maxItems: 1,
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Chọn loại',
                selectOnTab: true,
                options: list_type,
                render: {
                    item: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/type/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = `<span style="margin-right: 1rem;">
                        <img src="${static_url}/images/task/type/${item.elem}.jpg" 
                        style="height: 20px; width: 20px; border-radius: 15%;" alt=""> 
                        </span><span class="text-md mb-0 text-left">${item.text}</span>`;
                        return '<div class=" px-2">' + html + '</div>';
                    }
                },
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
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectizeAssignee: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#assignee_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Chọn Người thực hiện',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('assignee_id');
                    if (count == 0 && !!self.model.get('assignee_id')) {
                        self.$el.find('#assignee_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('assignee').name
                        })
                        self.$el.find('#assignee_id')[0].selectize.setValue(select_val);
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
                        text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">Thành viên: ' + item.name + '</div>' : '');
                        return '<div>' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    // let model_assignee = self.model.get("assignee") ?? [];
                    // console.log('model_assignee=============', model_assignee);
                    // model_assignee.push({ id: value });
                    self.model.set({
                        "assignee_id": value
                    });
                },
                onItemRemove: function (value) {
                    // console.log("onItemRemove========", value);
                    // let model_assignee = self.model.get("assignee") ?? [];
                    // // console.log("model_assignee========", model_assignee);
                    // for (var i = 0; i < model_assignee.length; i++) {
                    //     console.log("test_for_assignee========", i);
                    //     if (model_assignee[i]?.id === value) {
                    //         model_assignee.splice(i, 1);
                    //         i--;
                    //     }
                    // }
                    // console.log("model_assignee========", model_assignee);
                    self.model.set({
                        "assignee_id": null
                    });
                }
            });
        },
        selectize_verifier: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#verifier_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Người nghiệm thu',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('verifier_id');
                    if (count == 0 && !!self.model.get('verifier_id')) {
                        self.$el.find('#verifier_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('verifier').name
                        })
                        self.$el.find('#verifier_id')[0].selectize.setValue(select_val);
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
                        text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">Thành viên: ' + item.name + '</div>' : '');
                        return '<div>' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.model.set({
                        "verifier_id": value
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "verifier_id": null
                    });
                }
            });
        },
        load_parent_step: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'parent_process_step_id': { '$isnull': null } }
            ];
            let step_id = self.viewData?.id;
            let project_process_template_id = self.viewData?.project_process_template_id;
            if (!!project_process_template_id) {
                arr_filters.push({ 'project_process_template_id': { '$eq': project_process_template_id } })
            } else {
                if (!!step_id) {
                    arr_filters.push({ 'project_process_template_id': { '$eq': self.model.get("project_process_template_id") } });
                    arr_filters.push({ 'id': { '$neq': step_id } })
                }
            }
            // self.model.set({ "project_id": viewData?.project_id });
            if (!!query) {
                arr_filters.push({ 'name_for_search': { '$likeI': query } })
            }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "desc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/process_step?results_per_page=20" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_parent_step: function () {
            var self = this;
            var count3 = 0;
            var $select = self.$el.find("#parent_process_step_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn Bước chính',

                load: function (query, callback) {
                    console.log("project_process_step================", self.model.get('project_process_step'));
                    let select_val = self.model.get('parent_process_step_id');
                    if (count3 == 0 && !!self.model.get('parent_process_step_id')) {
                        self.$el.find('#parent_process_step_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('parent_process_step_name'),
                            name_for_search: self.model.get('parent_process_step_name_for_search')
                        })
                        self.$el.find('#parent_process_step_id')[0].selectize.setValue(select_val);
                        count3 += 1;
                    }
                    self.load_parent_step(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') + '</div>';
                    },
                    option: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.model.set({ "parent_process_step_id": value });
                    self.$el.find('#task_type')[0].selectize.setValue(2);
                },
                onItemRemove: function () {
                    self.model.set({ "parent_process_step_id": null });
                    self.$el.find('#task_type')[0].selectize.setValue(1);
                }
            });
        },
        renderComment: function (step_id = null) {
            // var self = this;
            // console.log("step_id", step_id);
            // if (!step_id) {
            //     return false;
            // }
            // var taskCommentView = new TaskCommentView({
            //     el: $('#process_step_comments'),
            //     viewData: { "task_id": step_id }
            // });
            // taskCommentView.render();
        },
        renderDocument: function (step_id = null, selectedPage = 1, pageSize = 10) {
            // projects_table
            if (!step_id) { return false; }
            var self = this;
            var arr_filters = [
                { 'project_process_step_id': { "$eq": step_id } }
            ];
            // , { 'org_id': { '$eq': org_id } }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "project_process_step_id", "direction": "asc" }]
            };
            var url = (self.getApp().serviceURL || "") + "/api/v1/" + self.subCollectionName +
                "?results_per_page=" + pageSize +
                (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    let currPage = response?.page ?? 1;
                    let documentArr = response?.objects ?? [];
                    let total_pages = response?.total_pages ?? 1;
                    self.$el.find("#document_table").grid({
                        primaryField: "id",
                        tools: [
                        ],
                        paginationMode: "server",
                        context: self,
                        refresh: true,
                        // primaryField: "id",
                        fields: [
                            { field: "stt", label: "#", width: 20 },
                            { field: "title", label: "Tiêu đề tài liệu", width: 200 },
                            {
                                field: "command", label: `<div class="text-center">Quản lý tải</div>`, width: 50,
                                command: [
                                    {
                                        "label": function () {
                                            return `<div class="text-center">
                                                <mat-icon _ngcontent-tba-c324="" role="img" svgicon="icon-plus-2"
                                                    class="mat-icon notranslate mat-icon-no-color" aria-hidden="true">
                                                    <svg class="text-white" xmlns="http://www.w3.org/2000/svg" width="100%"
                                                        height="100%" viewBox="0 0 24 24" fit=""
                                                        preserveAspectRatio="xMidYMid meet" focusable="false">
                                                        <use
                                                            href="${static_url}/vendor/coreui-icons/sprites/free.svg#cil-trash">
                                                        </use>
                                                    </svg>
                                                </mat-icon>
                                        <\div>`;
                                        },
                                        "action": function (params) {
                                            var url = (self.getApp().serviceURL || "") + "/api/v1/" + self.subCollectionName + "/" + params.rowData.id
                                            $.ajax({
                                                url: url,
                                                type: "DELETE",
                                                dataType: "json",
                                                success: function (response) {
                                                    self.getApp().notify({ message: 'Xóa tài liệu thành công' }, { type: "success" });
                                                    self.reloadCollection()
                                                    self.close()

                                                },
                                                error: function () {
                                                    self.getApp().notify({ message: 'Xóa tài liệu không thành công' }, { type: "danger" });
                                                },
                                            });
                                        },
                                        "class": function (params) {
                                            return "btn-danger btn-sm";
                                        }

                                    },
                                ],
                            }
                        ],
                        dataSource: documentArr,
                        pagination: {
                            page: currPage,
                            pageSize: pageSize,
                            totalPages: total_pages
                        },
                        onRowClick: function (event) {
                            var path = 'document/model?id=' + event.rowData.document_id
                            self.getApp().getRouter().navigate(path);
                            self.close()
                        },
                    });
                },
                error: function () {
                    self.getApp().notify("Lấy dữ liệu tài liệu lỗi!");
                },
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
    });
});