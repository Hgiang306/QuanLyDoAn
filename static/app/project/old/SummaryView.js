define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/summary.html'),
        schema = require('json!schema/ProjectSchema.json');
    var MenuView = require('app/project/MenuView');
    var StepDialogView = require('app/project_process/project_process_step/ModelDialogView');

    // var MembersView = require('./MembersView');
    var list_status = require('json!app/constant/TaskStatus.json');
    var background_colors = ['#f8f9fa', '#ffcc00', '#51cc8a', "#2059df", '#f15281'];
    var line_height = ['25px', '30px', '27px', '25px', '22px', '20px'];
    // var line_height = { "1": '20px', "2": '22px', "3": '25px', "4": '27px', "5": '30px' };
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
            // 
            var self = this;
            self.gantt_data = [];
            self.filterObj = {};
            // self.handlefetchPlanData = Date.now();

            var id = this.getApp().getRouter().getParam("id");
            if (id) {
                // self.getApp().showloading();
                $.ajax({
                    // url: self.serviceURL + '/user/current_user',
                    url: self.getApp().serviceURL + '/api/v1/project_summary?project_id=' + id,
                    dataType: "json",
                    success: function (data) {
                        self.model.set(data);
                        self.applyBindings();
                        self.registerEvents();
                        self.registerMenu();
                        self.fetchPlanData();
                        self.renderMemberView();
                        // self.getApp().hideloading();
                    },
                    error: function (XMLHttpRequest, textStatus, errorThrown) {
                        // self.getApp().hideloading();
                    }
                });
            } else {
                self.getApp().router.navigate("project/collection");
            }

        },
        registerEvents: function () {
            var self = this;
            self.init_gantt_chart();

            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Nhập nội dung tìm kiếm theo tên dự án" });
            let $textEl = self.$el.find("#grid_search input");
            let time_outs = [];
            let stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    time_outs.push(setTimeout(function () {
                        self.fetchPlanData();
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
            let ds_status = list_status.slice();
            ds_status.unshift({ value: null, text: "Tất cả" });
            self.$el.find('#status').combobox({
                textField: "text",
                valueField: "value",
                placeholder: "Chọn trạng thái",
                dataSource: ds_status,
            });
            self.$el.find('#status').on('change.gonrin', function (event) {
                self.filterObj['status'] = event.value;
                self.fetchPlanData();
                self.$el.find("#grid_search input").focus().select();
            });
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#summary")

        },
        renderMemberView: function () {
            var self = this;
            self.$el.find("#member-container").empty();
            var members = self.model.get("members");
            if ((!!members) && (members.length > 0)) {
                for (var i = 0; i < members.length; i++) {
                    // console.log("members[i]============",members[i]);
                    var tr_main = `<tr>
                    <td style="text-align: center;">${i + 1}</td>
                    <td><b>${members[i].employee_name}</b></td>        
                    </tr>
                    `;
                    self.$el.find("#member-container").append(tr_main);
                }
            }
        },
        fetchPlanData: function () {
            var project_id = this.getApp().getRouter().getParam("id");
            var self = this;
            if (!project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'project_id': { '$eq': project_id } }
            ];
            if (!!self.filterObj['status']) {
                arr_filters.push({
                    "status": { "$eq": self.filterObj['status'] }
                });
            }
            let text_search = self.$el.find("#grid_search input").val().trim();
            if (!!text_search) {
                arr_filters.push(
                    { "name_for_search": { "$likeI": self.getApp().convert_khongdau(text_search) } }
                );
            }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "start_time", "direction": "asc" }]
            };
            let path = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName +
                "?results_per_page=1000" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "") + "&project_id=" + project_id;
            $.ajax({
                // url: self.serviceURL + '/user/current_user',
                url: path,
                dataType: "json",
                success: function (data) {
                    // console.log("data", data);
                    // self.$el.find("#nums_per_page").html(data.num_results);
                    // self.renderPlanView(data.objects);
                    self.renderGanttChartView(data.objects);
                },
                error: function (XMLHttpRequest, xhr, errorThrown) {
                    self.getApp().notify(XMLHttpRequest.responseJSON.error_message, { type: "danger" });
                }
            });
        },
        renderGanttChartView: function (objects) {
            var self = this;

            var process_steps = objects;
            if ((!!process_steps) && (process_steps.length > 0)) {
                self.gantt_data = [];
                let step_quantity = {};
                let step_recordID = {};
                let step_recordID_count = 1;
                let sub_step_ord = {};

                for (var i = 0; i < process_steps.length; i++) {
                    if (!process_steps[i]?.start_time) {
                        continue;
                    }
                    let step_key = "temp_key";
                    if (!!process_steps[i]?.parent_project_process_step_id) {
                        step_key = process_steps[i].parent_project_process_step_id;
                    } else {
                        step_key = process_steps[i].id;
                    }

                    if (!!step_quantity[step_key]) {
                        step_quantity[step_key] = step_quantity[step_key] + 1;
                    } else {
                        step_quantity[step_key] = 1;
                    }
                }

                for (const key in step_quantity) {
                    if (Object.hasOwnProperty.call(step_quantity, key)) {
                        step_recordID[key] = step_recordID_count;
                        step_recordID_count = step_recordID_count + step_quantity[key];
                    }
                }

                for (var i = 0; i < process_steps.length; i++) {
                    if (!process_steps[i]?.start_time) {
                        continue;
                    }

                    if (!!process_steps[i].parent_project_process_step_id) {
                        if (!sub_step_ord[process_steps[i].parent_project_process_step_id]) {
                            sub_step_ord[process_steps[i].parent_project_process_step_id] = 0;
                        }
                        sub_step_ord[process_steps[i].parent_project_process_step_id] =
                            sub_step_ord[process_steps[i].parent_project_process_step_id] + 1;
                    }

                    let row_data = {};

                    let temp_record_id = i + 101;
                    let sub_step_ord_def = "00" + i;
                    let row_name = process_steps[i].name;

                    if (!process_steps[i].parent_project_process_step_id) {
                        temp_record_id = step_recordID[process_steps[i].id];
                    } else {
                        if (!!step_recordID[process_steps[i].parent_project_process_step_id]) {
                            temp_record_id = step_recordID[process_steps[i].parent_project_process_step_id] +
                                (sub_step_ord[process_steps[i].parent_project_process_step_id] || 1);
                        }
                        row_name = `<div class="displayflex"><div style="width: 10% !important; border-right: solid 0.5px #AAAAAA; text-align: center; font-weight: normal;">${sub_step_ord[process_steps[i].parent_project_process_step_id] ?? sub_step_ord_def}</div><div style="padding-left: 6px; width: 90% !important; font-weight: normal;">${process_steps[i].name}</div></div>`;
                    }

                    var start_time = process_steps[i].start_time * 1000;
                    var end_time = start_time + 1;
                    if (!!process_steps[i]?.end_time) {
                        end_time = process_steps[i].end_time * 1000;
                    }

                    var status = '';
                    list_status.forEach(element => {
                        if (process_steps[i].status == element.value) {
                            status = element.text;
                        }
                    });

                    let row_color = '';
                    if (process_steps[i].status == 3) {
                        row_color = background_colors[1];
                    } else if (process_steps[i].status == 4) {
                        row_color = background_colors[2];
                    } else if (process_steps[i].status == 5) {
                        row_color = background_colors[3];
                    }

                    if (process_steps[i].end_time < Date.now() / 1000 && process_steps[i].verify_status != 1) {
                        row_color = background_colors[4];
                    }


                    row_data["recordID"] = temp_record_id;
                    row_data["row"] = row_name;

                    row_data["uuid"] = process_steps[i].id;
                    row_data["dataBundle"] = {
                        "uuid": process_steps[i].id,
                        "parent_id": process_steps[i].parent_project_process_step_id ?? ""
                    };
                    row_data["bgcolor"] = row_color;

                    row_data["tooltip"] = status;
                    row_data["start"] = start_time;
                    row_data["end"] = end_time;
                    row_data["height"] = line_height[process_steps[i]?.priority || 0];


                    self.gantt_data.push(row_data);
                }


                self.ganttChart.refreshData();
                self.handleClickLines();
            }
        },
        init_gantt_chart: function () {
            var self = this;
            self.$el.find("#gantt_chart").html("");
            function refreshFunction() {
                return self.gantt_data;
            }
            //Parameters that the chart expects
            let params = {
                sidebarHeader: "Hiện tại không sử dụng",
                noDataFoundMessage: "Không có dữ liệu",
                startTimeAlias: "start",
                endTimeAlias: "end",
                idAlias: "recordID",
                rowAlias: "row",
                // linkAlias: 'link',
                linkAlias: null,
                tooltipAlias: "tooltip",
                // groupBy: "groupId,subGroupId",
                // groupByAlias: "group,subGroup",
                chartType: "month",
                templateColumnWidth: "300px",

                refreshFunction: refreshFunction
            }
            // "hour", "day", "week", "month", "quarter","year"

            //Create the chart.
            //On first render the chart will call its refreshData function on its own.
            self.ganttChart = new Gantt("gantt_chart", params);
            self.$el.find(`[data-chart-type]`).unbind("click").bind("click", function () {
                let chartType = this.dataset.chartType;
                self.ganttChart.refreshData({ "chartType": chartType });
                self.handleClickLines();
            });
            // self.ganttChart.refreshData();
        },
        handleClickLines: function () {
            var self = this;
            self.$el.find(`.gonrin-gantt-row-entry[data-uuid]`).unbind("click").bind("click", function () {
                let project_process_step_id = this.dataset.uuid;
                let taskDialogView = new StepDialogView({
                    viewData: { "id": project_process_step_id }
                });
                taskDialogView.on("saveTask", function (event) {
                    console.log("eventAddTask===============", event);
                    self.fetchPlanData();
                });
                taskDialogView.dialog();
            });
        }
    });
});