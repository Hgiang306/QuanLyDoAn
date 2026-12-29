define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/add_process_step.html');
    var schema = require('json!schema/ProjectSchema.json');
    // var school_codes = require('json!constant/school_code.json');
    var font_colors = ['#f8f9fa', '#ffcc00', '#51cc8a', '#f15281'];
    var background_color = "#ffa50092";

    var list_status = require('json!app/constant/TaskStatus.json');

    return Gonrin.DialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process_template",
        pathCollectionName: "project_process_template",
        passenger_id: null,
        tools: [],
        uiControl: {},
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            self.passenger_id = null;
            self.stored_data = {};
            var project_id = self.getApp().getRouter().getParam("project_id");
            self.stored_data["project_id"] = project_id;
            self.registerEvents();
            self.applyBindings();
            // self.selectizeImage();
        },
        registerEvents: function () {
            var self = this;
            self.selectize_project_process_template();

            // self.selectize_bus_scheduler();

            self.$el.find("#save_mp").unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find('#close_mp').unbind("click").bind("click", function () {
                self.close();
            });
            self.$el.find("#preview_display").unbind("click").bind("click", function () {
                self.fetchData();
            });

        },
        saveModel: function () {
            var self = this;
            if (!self.validateData()) {
                self.getApp().notify({ message: 'Information invalid!' }, { type: "danger" });
                return false;
            }
            // console.log('self.stored_data',self.stored_data);
            let data = JSON.stringify(self.stored_data);
            let path = self.getApp().serviceURL + self.urlPrefix + 'create_project_process_step_by_process_template';
            $.ajax({
                url: path,
                type: 'POST',
                data: data,
                headers: {
                    'content-type': 'application/json'
                },
                beforeSend: function () {
                    self.getApp().showloading();
                },
                complete: function () {
                    self.getApp().hideloading();
                },
                dataType: 'json',
                success: function (response) {
                    // self.ajax_type = 'put';
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    // self.trigger("saveProjectProcess", response);
                    self.close();
                    self.getApp().router.refresh();
                },
                error: function (request, textStatus, errorThrown) {
                    console.log("request", request.responseJSON);
                    try {
                        self.getApp().notify({ message: request.responseJSON.error_message }, { type: "warning" });
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
                    }
                }
            });
        },
        load_project_process_template: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': query } },
                        { 'code': { '$likeI': query } }
                    ]
                });
            }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "desc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/project_process_template?results_per_page=20" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_project_process_template: function () {
            var self = this;
            // var count2 = 0;
            var $select = self.$el.find("#project_process_template_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "code", "name_for_search"],
                preload: true,
                placeholder: 'Choose project process template..',

                load: function (query, callback) {
                    self.load_project_process_template(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let text = "";
                        text = item?.code ? text + item.code + ' - ' : text;
                        text = item?.name ? text + item.name : text;
                        text = item?.vehicle ? text + item.vehicle.license_plate : text;

                        return '<div class="item">' + '<span class="ten">' + text + '</span>' + '</div>';
                    },
                    option: function (item, escape) {
                        let text = "";
                        text = item?.code ? text + item.code + ' - ' : text;
                        text = item?.name ? text + item.name : text;
                        text = item?.vehicle ? text + item.vehicle.license_plate : text;

                        return '<div class=" px-2 border-bottom">' +
                            '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + text + '</div>' + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    // self.model.set({
                    //     "bus_scheduler_id": value
                    // });
                    self.stored_data['project_process_template_id'] = value;
                    self.$el.find(".preview_display").show();
                    self.$el.find(".table_preview_display").hide();

                },
                onItemRemove: function () {
                    // self.model.set({
                    //     "bus_scheduler_id": null,
                    // });
                    self.stored_data['project_process_template_id'] = null;
                    self.$el.find(".preview_display").hide();
                    self.$el.find(".table_preview_display").hide();
                }
            });
        },
        fetchData: function () {
            var self = this;
            if (!self.stored_data['project_process_template_id']) {
                return false;
            }
            let path = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName +
                "/" + self.stored_data['project_process_template_id'];
            $.ajax({
                // url: self.serviceURL + '/user/current_user',
                url: path,
                dataType: "json",
                success: function (data) {
                    // console.log("data", data);
                    // self.$el.find("#nums_per_page").html(data.num_results);
                    self.$el.find(".table_preview_display").show();
                    self.renderPlanView(data.process_steps);
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {

                }
            });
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
                    // var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";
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
                    var tr_main = `<tr data-stepid="${process_steps[i].id}">
                    <td colspan='2' style="font-weight: 550;">${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>                  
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
                    // var done_time = (!!process_steps[i].done_time) ? moment.unix(process_steps[i].done_time).format("DD/MM/YYYY") : "";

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
                    var tr_main = `<tr data-stepid="${process_steps[i].id}" 
                        data-parentstepid="${process_steps[i].parent_process_step_id}">
                    <td style="width: 50px;">${sub_step_ord[process_steps[i].parent_process_step_id]}</td>
                    <td>${process_steps[i].name}</td>
                    <td>${start_time}</td>
                    <td>${end_time}</td>   
                    <td style="color: ${row_color}; font-weight: ${font_weight};">${status}</td>
                    <td></td>
                    </tr>
                    `;
                    let last_child_step = self.$el.find(`tr[data-parentstepid="${process_steps[i].parent_process_step_id}"]`).last();
                    if (last_child_step.length > 0) {
                        last_child_step.after(tr_main);
                    } else {
                        // console.log("last_child_step2");
                        self.$el.find(`tr[data-stepid="${process_steps[i].parent_process_step_id}"]`).after(tr_main);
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
                }
            }
        }
    });
});