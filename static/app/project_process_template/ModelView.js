define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/model.html'),
        schema = require('json!schema/ProjectProcessTemplateSchema.json');
    var font_colors = ['#f8f9fa', '#ffcc00', '#51cc8a', '#f15281'];
    var background_color = "#ffa50092";

    var list_status = require('json!app/constant/TaskStatus.json');

    var StepDialogView = require('app/project_process_template/process_step/ModelDialogView');

    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process_template",
        pathCollectionName: "project_process_template",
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
        uiControl: {},
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            var id = this.getApp().getRouter().getParam("id");
            if (id) {
                //progresbar quay quay
                this.model.set('id', id);
                this.model.fetch({
                    success: function (data) {
                        self.$el.find("#title_model").html("Planning template detail");
                        self.registerEvents();
                        self.applyBindings();
                        self.$el.find("#process_collection").show();
                        // self.$el.find("#nums_per_page").html(data.num_results);
                        self.renderPlanView(self.model.get("process_steps"));
                        // self.selectizeImage();
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                // self.$el.find('#delete')
                self.$el.find("#title_model").html("Create planning template detail");
                self.$el.find('#delete').hide();
                self.registerEvents();
                self.applyBindings();
                // self.selectizeImage();
            }
        },
        registerEvents: function () {
            var self = this;
            self.$el.find('#active').combobox({
                textField: "text",
                valueField: "value",
                dataSource: [
                    { text: "Hoạt động", value: 1 },
                    { text: "Khóa Hoạt động", value: 0 }
                ],
            });
            // self.selectize_project_type();
            // self.selectize_project_category();

            self.$el.find("#save").unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find('#back').click(function () {
                self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                // Backbone.history.history.back();
            });
            self.$el.find("#delete").unbind("click").bind("click", function (event) {
                event.stopPropagation();
                let message_ = `<div style="text-align:center" class="trash">
                    <p style="color: #267fec; font-size:2rem;" class="fw-bold">Xác nhận</p>
                    <div style="
                        text-align: center;
                        font-size: 1rem;">
                        <div  class="mt-2">Bạn muốn xóa dữ liệu này?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.model.destroy({
                            success: function (model, response) {
                                self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                                self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                            },
                            error: function (model, xhr, options) {
                                self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                            }
                        });
                    }
                });
                $('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                $('.modal-content').css('height', '12rem').css('margin-top', '200px');
                $('.modal-footer').addClass('d-flex justify-content-center');

            });
            self.$el.find('#create_process_step').unbind("click").bind("click", function () {
                var project_process_template_id = self.getApp().getRouter().getParam("id");
                if (!!project_process_template_id) {
                    let taskDialogView = new StepDialogView({
                        viewData: { "project_process_template_id": project_process_template_id }
                    });
                    taskDialogView.on("saveTask", function (event) {
                        console.log("eventAddTask===============", event);
                        self.getApp().getRouter().refresh();

                    });
                    taskDialogView.dialog();
                }

            });
        },
        saveModel: function () {
            var self = this;
            if (self.validateData()) {
                self.model.save(null, {
                    success: function (model, response, options) {
                        // console.log("respose=====",model,respose,options);
                        self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                        // self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                        self.getApp().getRouter().navigate(self.pathCollectionName + "/model?id=" + response?.id);
                    },
                    error: function (model, xhr, options) {
                        self.getApp().notify({ message: self.getApp().translate('save_error') }, { type: "danger" });
                    }
                });
            } else {
                self.getApp().notify({ message: 'Information invalid!' }, { type: "danger" });
            }
        },
        renderPlanView: function (objects) {
            var self = this;
            let thoi_gian_hoan_thanh = 0;
            let row_hoan_thanh_id = '';

            self.$el.find("#plan-container").html("");
            var process_steps = objects;
            if ((!!process_steps) && (process_steps.length > 0)) {
                self.$el.find("#plan-container").closest("table").show();
                let sub_step_ord = {};
                for (var i = 0; i < process_steps.length; i++) {
                    if (!!process_steps[i].done_time && process_steps[i].done_time > thoi_gian_hoan_thanh) {

                        thoi_gian_hoan_thanh = process_steps[i].done_time;
                        row_hoan_thanh_id = process_steps[i].id;
                        console.log("process_steps[i].done_time", thoi_gian_hoan_thanh, row_hoan_thanh_id);
                    }
                    if (!!process_steps[i].parent_process_step_id) {
                        continue;
                    }
                    sub_step_ord[process_steps[i].id] = 0;
                    var start_time = (!!process_steps[i].start_time) ? moment.unix(process_steps[i].start_time).format("DD/MM/YYYY") : "";
                    var end_time = (!!process_steps[i].end_time) ? moment.unix(process_steps[i].end_time).format("DD/MM/YYYY") : "";
                    var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";
                    var status = '';
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                        }
                    });
                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = font_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = font_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = font_colors[3];
                    }
                    let font_weight = '400';
                    if (process_steps[i].status == 3 || process_steps[i].status == 4 || process_steps[i].status == 5) {
                        font_weight = '550';
                    }
                    var tr_main = `<tr class="hover-pointer" data-stepid="${process_steps[i].id}">
                    <td colspan='2' style="font-weight: 550;">${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>
                    <td>${done_time}</td>                    
                    <td  style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    <td></td>
                    </tr>
                    `;
                    self.$el.find("#plan-container").append(tr_main);

                }
                for (var i = 0; i < process_steps.length; i++) {
                    if (!process_steps[i].parent_process_step_id) {
                        continue;
                    }
                    sub_step_ord[process_steps[i].parent_process_step_id] = !!sub_step_ord[process_steps[i]?.parent_process_step_id]
                        ? (sub_step_ord[process_steps[i].parent_process_step_id] + 1) : 1;
                    var start_time = (!!process_steps[i].start_time) ? moment.unix(process_steps[i].start_time).format("DD/MM/YYYY") : "";
                    var end_time = (!!process_steps[i].end_time) ? moment.unix(process_steps[i].end_time).format("DD/MM/YYYY") : "";
                    var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";

                    var status = '';
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                        }
                    });
                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = font_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = font_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = font_colors[3];
                    }
                    let font_weight = '400';
                    if (process_steps[i].status == 3 || process_steps[i].status == 4 || process_steps[i].status == 5) {
                        font_weight = '550';
                    }
                    var tr_main = `<tr class="hover-pointer" data-stepid="${process_steps[i].id}" 
                        data-parentstepid="${process_steps[i].parent_process_step_id}">
                    <td style="width: 50px;">${sub_step_ord[process_steps[i].parent_process_step_id]}</td>
                    <td>${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>
                    <td>${done_time}</td>     
                    <td style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    <td></td>
                    </tr>
                    `;
                    let last_child_step = self.$el.find(`tr[data-parentstepid="${process_steps[i].parent_process_step_id}"]`).last();
                    if (last_child_step.length > 0) {
                        last_child_step.after(tr_main);
                    } else {
                        console.log("last_child_step2");
                        self.$el.find(`tr[data-stepid="${process_steps[i].parent_process_step_id}"]`).after(tr_main);
                    }
                }
                self.$el.find('table tbody tr').unbind("click").bind("click", function (event) {
                    event.stopPropagation();
                    let project_process_step_id = this.dataset.stepid;
                    console.log("project_process_step_id", project_process_step_id);
                    let taskDialogView = new StepDialogView({
                        viewData: { "id": project_process_step_id }
                    });
                    taskDialogView.on("saveTask", function (event) {
                        console.log("eventAddTask===============", event);
                        self.fetchData();
                    });
                    taskDialogView.dialog();
                    // self.$el.find(this).closest('tr').remove();
                    // self.$el.find('tr').removeClass("bg_green");
                    // self.$el.find(this).closest('tr').addClass("bg_green");

                });

                if (!!row_hoan_thanh_id) {
                    self.$el.find(`tr[data-stepid="${row_hoan_thanh_id}"]`).css({
                        "background-color": background_color
                    });
                    // row_hoan_thanh_id
                }
            }

        },
        load_project_type: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': self.getApp().convert_khongdau(query) } },
                        { 'code': { '$likeI': self.getApp().convert_khongdau(query) } }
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
                (self.getApp().serviceURL || "") + "/api/v1/project_type?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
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
        selectize_project_type: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#project_type_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: 'Chọn Loại dự án',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('project_type_id');
                    if (count == 0 && !!self.model.get('project_type_id')) {
                        self.$el.find('#project_type_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('project_type').name,
                            code: self.model.get('project_type').code
                        })
                        self.$el.find('#project_type_id')[0].selectize.setValue(select_val);
                        count += 1;
                    }
                    self.load_project_type(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="ten">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = text + (item.name ? '<span class="ten">' + escape(item.name) + '</span>' : '');
                        return '<div class=" px-2 border-bottom">' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.model.set({
                        "project_type_id": value
                    });
                },
                onItemRemove: function () {
                    self.model.set({
                        "project_type_id": null
                    });
                }
            });
        },
        load_project_category: function (query = '', callback) {
            var self = this;
            var arr_filters = [
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': self.getApp().convert_khongdau(query) } },
                    ]
                });
            }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "name", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/project_category?results_per_page=50" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_project_category: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#project_category_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Chọn hạng mục dự án',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('project_category_id');
                    if (count == 0 && !!self.model.get('project_category_id')) {
                        self.$el.find('#project_category_id')[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get('project_category').name,
                        })
                        self.$el.find('#project_category_id')[0].selectize.setValue(select_val);
                        count += 1;
                    }
                    self.load_project_category(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="ten">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = text + (item.name ? '<span class="ten">' + escape(item.name) + '</span>' : '');
                        return '<div class=" px-2 border-bottom">' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.model.set({
                        "project_category_id": value
                    });
                },
                onItemRemove: function () {
                    self.model.set({
                        "project_category_id": null
                    });
                }
            });
        },
    });
});