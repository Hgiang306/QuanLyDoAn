define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/process_view.html'),
        schema = require('json!schema/ProjectSchema.json');
    var Helper = require("app/common/Helper");

    var MenuView = require('app/project/MenuView');
    var StepDialogView = require('app/project_process/project_process_step/ModelDialogView');
    var font_colors = ['#f8f9fa', '#ffcc00', '#51cc8a', "#2059df", '#f15281'];
    var background_color = "#ffa50092";

    var list_status = require('json!app/constant/TaskStatus.json');
    var AddProcessStepDialogView = require('app/project_process/AddProcessStepDialogView');
    // var ProjectProcessRevisionView = require('app/admin/project_process/project_process_revision/CollectionDialogView');

    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project",
        pathCollectionName: "project_process_step",
        tools: [],
        uiControl: {},
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;

            var project_id = this.getApp().getRouter().getParam("project_id");
            if (project_id) {
                //progresbar quay quay
                this.model.set('id', project_id);
                this.model.fetch({
                    success: function (data) {
                        self.registerEvents();
                        self.applyBindings();
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                // self.$el.find('#delete')
                // self.$el.find("#title_model").html("Tạo mới Quy trình dự án");
                // self.$el.find('#delete').hide();
                // self.registerEvents();
                // self.applyBindings();
            }

            // var project_id = this.getApp().getRouter().getParam("project_id");
            self.registerMenu();
            self.fetchData();

        },
        fetchData: function () {
            var project_id = this.getApp().getRouter().getParam("project_id");
            var self = this;
            if (!project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'project_id': { '$eq': project_id } }
            ];

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "start_time", "direction": "asc" },
                { "field": "created_at", "direction": "asc" }]
            };
            let path = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName +
                "?results_per_page=1000" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "") + "&project_id=" + project_id;
            $.ajax({
                // url: self.serviceURL + '/user/current_user',
                url: path,
                dataType: "json",
                success: function (data) {
                    // console.log("data", data);
                    self.$el.find("#nums_per_page").html(data.num_results);
                    self.renderPlanView(data.objects);
                },
                error: function (request, textStatus, errorThrown) {
                    try {
                        self.getApp().notify(request.responseJSON.error_message, {type: "danger"});
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("project_id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#manage_workflow")
            
        },
        registerEvents: function () {
            var self = this;

            self.$el.find('#btn_create').unbind("click").bind("click", function () {
                var project_id = self.getApp().getRouter().getParam("project_id");
                let taskDialogView = new StepDialogView({
                    viewData: { "project_id": project_id }
                });
                taskDialogView.on("saveTask", function (event) {
                    // console.log("eventAddTask===============", event);
                    self.fetchData();
                });
                taskDialogView.dialog();
            });
            
            self.$el.find("#btn_create_by_process_template").unbind("click").bind("click", function () {
                var addProcessStepView = new AddProcessStepDialogView({
                    // viewData: { "selected_date": selected_date }
                })
                addProcessStepView.dialog({ "size": "large" });
            });

            // self.$el.find("#project_process_revision").unbind("click").bind("click", function () {
            //     var projectProcessRevisionView = new ProjectProcessRevisionView({
            //         viewData: {
            //             "project_id": self.model.get("id"),
            //             "project_name": self.model.get("name")
            //         }
            //     });
            //     projectProcessRevisionView.dialog({ "size": "large" });
            // });


        },
        // saveModel: function () {
        //     var self = this;
        //     if (self.validateData()) {
        //         self.model.save(null, {
        //             success: function (model, respose, options) {
        //                 // console.log("respose=====",model,respose,options);
        //                 self.getApp().notify(self.getApp().translate("save_successfully"));
        //                 self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
        //             },
        //             error: function (model, xhr, options) {
        //                 self.getApp().notify(self.getApp().translate('save_error'));

        //             }
        //         });
        //     } else {
        //         self.getApp().notify({ message: 'Information invalid!' }, { type: "danger" });
        //     }
        // },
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
                        // console.log("process_steps[i].done_time", process_steps[i]);
                    }
                    if (!!process_steps[i].parent_project_process_step_id) {
                        continue;
                    }
                    sub_step_ord[process_steps[i].id] = 0;
                    // Helper.timestampToString(datetime);
                    var start_time = (!!process_steps[i].start_time) ? moment.unix(process_steps[i].start_time).format("DD/MM/YYYY") : "";
                    var end_time = (!!process_steps[i].end_time) ? moment.unix(process_steps[i].end_time).format("DD/MM/YYYY") : "";
                    var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";
                    var status = '';
                    
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                            if (Date.now()/1000 > process_steps[i].end_time && process_steps[i].verify_status != 1) {
                                status = "Trễ"
                            }
                        }
                    });
                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = font_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = font_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = font_colors[3];
                    };

                     if (status == "Trễ") {
                        row_color = font_colors[4]
                    }
                    let font_weight = '400';
                    if (process_steps[i].status == 3 || process_steps[i].status == 4 || process_steps[i].status == 5 || status == "Trễ") {
                        font_weight = '550';
                    }
                    var tr_main = `<tr data-stepid="${process_steps[i].id}">
                    <td colspan='2' style="font-weight: 550;">${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>
                    <td>${done_time}</td>                    
                    <td  style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    </tr>
                    `;
                    self.$el.find("#plan-container").append(tr_main);

                }
                for (var i = 0; i < process_steps.length; i++) {
                    if (!process_steps[i].parent_project_process_step_id) {
                        continue;
                    }
                    sub_step_ord[process_steps[i].parent_project_process_step_id] = !!sub_step_ord[process_steps[i]?.parent_project_process_step_id]
                        ? (sub_step_ord[process_steps[i].parent_project_process_step_id] + 1) : 1;
                    var start_time = (!!process_steps[i].start_time) ? moment.unix(process_steps[i].start_time).format("DD/MM/YYYY") : "";
                    var end_time = (!!process_steps[i].end_time) ? moment.unix(process_steps[i].end_time).format("DD/MM/YYYY") : "";
                    var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";

                    var status = '';
                    
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                            if (Date.now()/1000 > process_steps[i].end_time && process_steps[i].verify_status != 1) {
                                status = "Trễ"
                            }
                        }
                    });
                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = font_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = font_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = font_colors[3];
                    }; 
                    
                    if (status == "Trễ") {
                        row_color = font_colors[4]
                    }
                    let font_weight = '400';
                    if (process_steps[i].status == 3 || process_steps[i].status == 4 || process_steps[i].status == 5 || status == "Trễ") {
                        font_weight = '550';
                    }
                    var tr_main = `<tr data-stepid="${process_steps[i].id}" 
                        data-parentstepid="${process_steps[i].parent_project_process_step_id}">
                    <td style="width: 50px;">${sub_step_ord[process_steps[i].parent_project_process_step_id]}</td>
                    <td>${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>
                    <td>${done_time}</td>     
                    <td style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    </tr>
                    `;
                    let last_child_step = self.$el.find(`tr[data-parentstepid="${process_steps[i].parent_project_process_step_id}"]`).last();
                    if (last_child_step.length > 0) {
                        last_child_step.after(tr_main);
                    } else {
                        // console.log("last_child_step2");
                        self.$el.find(`tr[data-stepid="${process_steps[i].parent_project_process_step_id}"]`).after(tr_main);
                    }
                }
                self.$el.find('table tbody tr').unbind("click").bind("click", function (event) {
                    event.stopPropagation();
                    let project_process_step_id = this.dataset.stepid;
                    // console.log("project_process_step_id", project_process_step_id);
                    let taskDialogView = new StepDialogView({
                        viewData: { "id": project_process_step_id }
                    });
                    taskDialogView.on("saveTask", function (event) {
                        // console.log("eventAddTask===============", event);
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

        }

    });
});