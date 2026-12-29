define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/model.html'),
        schema = require('json!schema/ProjectProcessSchema.json');
    // var storejs = require('vendor/store');
    var list_type = require('json!app/constant/TaskTypes.json'),
        list_priority = require('json!app/constant/TaskPriorities.json');
    var list_status_object = require('json!app/constant/TaskStatus.json');
    // var TaskDialogView = require('app/admin/task/ModelDialogView');
    var StepDialogView = require('app/admin/project_process/project_process_step/ModelDialogView');
    var background_colors = ['#f8f9fa', '#ffa50092', '#81ca0692']
    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project_process",
        subCollectionName: "project_process_step",
        diagram_container: '#diagram_container',
        diagram_blockList: '#diagram_blocklist',
        diagram_canvas: '#diagram_canvas',
        storedDiagramTasks: [],
        tempTaskIds: [],
        tools: [],
        uiControl: {},
        flowyModel: null,
        validateData: function () {
            return true;
        },
        render: function () {
            // $('#sidebar').addClass('hide');
            $('#header').addClass('d-none');
            var self = this;
            self.text_search = null;
            let id = this.getApp().getRouter().getParam("id");
            let project_id = this.getApp().getRouter().getParam("project_id");
            if (id) {
                //progresbar quay quay
                this.model.set('id', id);
                this.model.fetch({
                    success: function (data) {
                        self.$el.find("#title_model").html("Chỉnh sửa Quy Trình");
                        self.registerEvents();
                        self.applyBindings();
                        console.log("self_model==========", self.model.toJSON(), typeof (self.model.get("stored_map")))
                        self.renderDiagram(self.model.get("stored_map"));
                        self.$el.find("#version_detail").html("Version: " + self.model.get("version"));
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                // self.$el.find('#delete')
                if (!project_id) {
                    self.$el.html('Không tồn tại dự án!');
                    return false;
                } else {
                    self.model.set("project_id", project_id);
                }
                self.$el.find("#title_model").html("Tạo mới Quy Trình");
                self.$el.find('#delete').hide();
                self.registerEvents();
                self.applyBindings();
                self.renderDiagram();
            }
            self.fetchProjectHeader();
        },
        fetchProjectHeader: function () {
            var self = this;
            let project_id = this.getApp().getRouter().getParam("project_id");
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + 'project' +
                "/" + project_id;
            console.log('fetchProjectHeader_url', url);
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    console.log("fetchProjectHeader===", response);
                    self.$el.find('#project_detail').html(response.name);
                },
                error: function () {
                    console.log("fetchProjectHeader is error");
                },
            });
        },
        renderDiagram: function (stored_map = null) {
            var self = this;
            self.$el.find(self.diagram_container).diagrambox({
                // release: function () {
                //     console.log('test_release=====================================');
                //     self.handleBlockList();
                //     return true;
                // },
                process_complete: function () {
                    console.log('processComplete=====================================');
                    self.handleBlockList();
                    return true;
                },
                rearrange: function () {
                    console.log('dg_rearrange___========================');
                    self.handleBlockList();
                    return false;
                },
                snapping: function (drag, first, parent) {
                    console.log('snapping========================', drag);
                    if (drag.dataset.handle === 'create-new') {
                        drag.classList.remove("d-flex");
                        drag.style.removeProperty('margin-bottom');
                        drag.style.minHeight = "70px";
                        let temp_id = self.genTempId();
                        drag.dataset.uuid = temp_id;
                        // let temp_inner = drag.querySelector(".create-new-temp-inner");
                        // temp_inner.parentNode.removeChild(temp_inner);
                        drag.innerHTML = `
                        <div class="p-2 d-flex justify-content-between align-items-start">
                            <div class="col ml--2">
                                <div class="d-flex justify-content-between align-items-center flex-nowrap">
                                    <div class="text-right text-muted">
                                        <div style="max-width: 259px; white-space: nowrap; overflow: hidden; 
                                        text-overflow: ellipsis;">CREATE NEW TASK</div>
                                    </div>
                                    <div>
                                        <button class="btn btn-sm btn-light text-success p-0" style="border-width: 0;" title="Delete" type="button" id="clear_diagram">
                                            <mat-icon _ngcontent-tba-c324="" role="img" data-action="reload_page"
                                                class="mat-icon notranslate mat-icon-no-color" aria-hidden="true" svgicon="icon-plus-2">
                                                <svg class="text-success text-bold" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"
                                                    viewBox="0 0 24 24" fit="" preserveAspectRatio="xMidYMid meet" focusable="false">
                                                    <use href="${static_url}/vendor/coreui-2022-icons/sprites/free.svg#cil-sync">
                                                    </use>
                                                </svg>
                                            </mat-icon>
                                        </button>
                                    </div>
                                </div>
                                <div class="d-flex justify-content-between align-items-center flex-nowrap">
                                    <div><img style="height: 20px; width: 20px; border-radius: 15%;" alt="Story" title="Story" src="/admin/static14/images/task/type/Yêu cầu người dùng.jpg"></div>
                                    <div><img style="height: 20px; width: 20px;" alt="Medium" title="Medium" src="/admin/static14/images/task/priorities/Medium.jpg"></div>

                                    <div class="badge bg-secondary rounded-pill" style="margin-right: auto;">-</div>
                                    <div class="small text-medium-emphasis">CNT</div>
                                </div>
                            </div>
                        </div>`;
                        self.create_new_step(temp_id);
                    }
                    let drag_uuid = drag.dataset.uuid;
                    console.log('drag_uuid==============', drag_uuid);
                    if (!self.storedDiagramTasks.includes(drag_uuid)) {
                        self.storedDiagramTasks.push(drag_uuid);
                        console.log('drag_uuid==============', self.storedDiagramTasks);
                    } else {
                        return false;
                    }
                    self.$el.find('#diagram_blocklist').find(`[data-uuid="${drag_uuid}"]`).addClass('d-none');
                    return true;
                },
                dblclick_handler: function (event, block_el, block_type) {
                    console.log('dblclick_handler========================', event, block_el, block_type);
                    if (block_type == 'dg_block' || block_type == 'dg_el_prototype') {
                        self.openTaskModal(block_el.dataset.uuid, block_el, block_type);
                    }
                    return true;
                },
            });
            if (!!stored_map) {
                stored_map.html = stored_map?.html.replaceAll("/static/", static_url + "/");
                self.$el.find(self.diagram_container).data('gonrin').diagram_import(stored_map);
            }
            self.storedDiagramTasks = self.$el.find(self.diagram_container).data('gonrin').diagram_toArray();
            // getAttribute() // setAttribute() // hasAttribute() // hasAttributes() 
            self.renderBlockList(self.model.get("id"));
            console.log('================toArray====================', self.$el.find(self.diagram_container).data('gonrin').diagram_toArray());
            console.log('diagram_parentArray====================', self.$el.find(self.diagram_container).data('gonrin').dg_parentArray());;
        },
        renderBlockList: function (id = null, status = null, ele = 'diagram_blocklist') {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'active': { '$eq': 1 } }
            ];
            if (!!id) {
                arr_filters.push({ 'project_process_id': { '$eq': id } });
            }
            if (!!status) {
                arr_filters.push({ 'status': { '$eq': status } });
            }
            
            // if (!!self.text_search) {
            //     arr_filters.push({
            //         "$or": [
            //             { 'name_for_search': { '$likeI': self.getApp().convert_khongdau(self.text_search) } },
            //             { 'code': { '$likeI': self.getApp().convert_khongdau(self.text_search) } }
            //         ]
            //     });
            // }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "ordinal", "direction": "asc" },
                { "field": "created_at", "direction": "asc" }]
            };
            var url = (self.getApp().serviceURL || "") + "/api/v1/" + self.subCollectionName +
                "?results_per_page=50" + "&q=" + JSON.stringify(query_filter);
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    // console.log("fetchTaskData", response);
                    self.$el.find('#' + ele).html('');
                    $.each(response.objects, function (idx, item) {
                        self.appendTaskHtml(ele, item);
                    });
                    self.$el.find(self.diagram_container).data('gonrin').init_children();
                    // self.registerBlockListEvents();
                },
                error: function () {
                    console.log("fetchData is error");
                },
            });
        },
        innerTaskHtml: function (task_object = {}) {
            // console.log("task_obj===", task_object);
            return `
            <div class="p-2 d-flex justify-content-between align-items-start">
                <div class="col ml--2">
                    <div class="d-flex justify-content-between align-items-center flex-nowrap">
                        <div class="text-right text-muted">
                            <div style="max-width: 259px;" class="ov_ellipsis">${task_object?.name || ''}</div>
                        </div>
                        <div>
                            <button class="btn btn-sm btn-light text-success p-0" style="border-width: 0;" title="Delete" type="button" id="sync_elem">
                                <mat-icon _ngcontent-tba-c324="" role="img" data-action="reload_page"
                                    class="mat-icon notranslate mat-icon-no-color" aria-hidden="true" svgicon="icon-plus-2">
                                    <svg class="text-success text-bold" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"
                                        viewBox="0 0 24 24" fit="" preserveAspectRatio="xMidYMid meet" focusable="false">
                                        <use href="${static_url}/vendor/coreui-2022-icons/sprites/free.svg#cil-sync">
                                        </use>
                                    </svg>
                                </mat-icon>
                            </button>
                        </div>
                    </div>
                    <div class="d-flex justify-content-between align-items-center flex-nowrap">
                        <div><img style="height: 20px; width: 20px; border-radius: 15%;" 
                        alt="${list_type[task_object.type - 1 ?? 0].elem}" title="${list_type[task_object.type - 1 ?? 0].elem}"
                        src="${static_url}/images/task/type/${list_type[task_object.type - 1 ?? 0].elem}.jpg" ></img></div>
                        <div><img style="height: 20px; width: 20px;"
                        alt="${list_priority[task_object.priority - 1 ?? 0].elem}" title="${list_priority[task_object.priority - 1 ?? 0].elem}" 
                        src="${static_url}/images/task/priorities/${list_priority[task_object.priority - 1 ?? 0].elem}.jpg" alt=""></img></div>
                        <div style="margin-right: auto;"><img style="height: 20px; width: 20px; border-radius: 15%;" 
                        alt="${list_status_object[task_object.status - 1 ?? 0].elem}" title="${list_status_object[task_object.status - 1 ?? 0].elem}"
                        src="${static_url}/images/task/status/${list_status_object[task_object.status - 1 ?? 0].elem}.jpg" ></img></div>


                        <div class="small text-medium-emphasis">${task_object?.code || ''}</div>
                    </div>
                </div>
            </div>`;
        },
        appendTaskHtml: function (container = '', task_object = {}, update = false) {
            var self = this;
            let dnone_class = '';
            // console.log('self.storedDiagramTasks===========',self,self.storedDiagramTasks);
            if (!!task_object?.id && self.storedDiagramTasks.includes(task_object.id)) {
                dnone_class = 'd-none';
            }

            let background_color = '';
            if (!!task_object?.status && !!background_colors[task_object.status - 1]) {
                background_color = 'background-color: ' + background_colors[task_object.status - 1] + ' !important;';
            }
            if (!update) {
                let html_task = `
                <div class="mt-2  ${dnone_class}" data-uuid="${task_object?.id || ''}"
                    style="min-height: 70px; border: 1px solid #00000020; border-radius: .25rem;
                    ${background_color} padding: 0px !important;" id="task_${task_object?.id || ''}">
                    ${self.innerTaskHtml(task_object)}
                </div>`;
                self.$el.find('#' + container).append(html_task);
            }
        },
        openTaskModal: function (task_id = null, block_el, block_type) {
            // var self = this;
            let taskDialogView = new StepDialogView({
                viewData: { "id": task_id }
            });
            // console.log('taskDialogView================',taskDialogView);
            this.eventSaveTask(taskDialogView, block_el, block_type);
            // self.eventUpdateTask(taskDialogView);
            taskDialogView.dialog();
        },
        eventSaveTask: function (modelDialog, block_el, block_type) {
            var self = this;
            modelDialog.on("saveTask", function (event) {
                console.log("eventAddTask===============", event);

                if (!!block_el && block_type == 'dg_block') {
                    if (!!event.status && !!background_colors[event.status - 1]) {
                        self.$el.find(block_el).css('background-color', background_colors[event.status - 1]);
                    }
                    self.$el.find(self.diagram_container).data('gonrin').dg_update_element(block_el, {},
                        self.innerTaskHtml(event));
                } else if (!!block_el && block_type == 'dg_el_prototype') {
                    if (!!event.status && !!background_colors[event.status - 1]) {
                        self.$el.find(block_el).css('background-color', background_colors[event.status - 1]);
                    }
                    block_el.innerHTML = self.innerTaskHtml(event);
                }
                self.saveModel();
            });
        },
        handleBlockList: function () {
            var self = this;
            self.storedDiagramTasks = self.$el.find(self.diagram_container).data('gonrin').diagram_toArray();
            console.log("storedDiagramTasks===============", self.storedDiagramTasks);
            self.$el.find('.blockelem.dg-el-prototype').removeClass('d-none');
            let blockChildList = document.querySelector(self.diagram_blockList).children;
            for (let i = 0; i < blockChildList.length; i++) {
                let blockChildId = blockChildList[i].dataset.uuid;
                if (self.storedDiagramTasks.includes(blockChildId)) {
                    blockChildList[i].classList.add('d-none');
                }
            }
        },
        show_header_and_sidebar: function () {
            // $('#sidebar').removeClass('hide');
            $('#header').removeClass('d-none');
        },
        registerEvents: function () {
            var self = this;
            self.$el.find("#save_project_process").unbind("click").bind("click", function () {
                let message_ = `<div class="process-version text-center">
                    <img style="width: 30%" src="${static_url}/images/default_images/xls.svg" alt="Tài liệu">
                    <div style="font-weight: bold; text-transform: uppercase; font-size: 1.5rem;">
                        <div style="color: #267fec" class="text-center">Bạn muốn tạo phiên bản mới?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.model.set("id", null);
                        self.saveModel(true);
                    } else {
                        self.saveModel(true);
                    }
                });
                // $('.modal-dialog').css('max-width', '50%').css('margin-top', '100px');
                // $('.modal-footer').addClass('d-flex justify-content-center');

            });
            self.$el.find('#back').click(function () {
                self.show_header_and_sidebar();
                // Backbone.history.history.back();
                var path = "project/summary?id=" + self.getApp().getRouter().getParam("project_id");
                self.getApp().router.navigate(path);
            });
            self.$el.find("#delete").unbind("click").bind("click", function () {
                self.model.destroy({
                    success: function (model, response) {
                        self.getApp().notify('Xoá dữ liệu thành công');
                        self.show_header_and_sidebar();
                        self.getApp().getRouter().navigate(self.collectionName + "/collection");
                    },
                    error: function (model, xhr, options) {
                        self.getApp().notify('Xoá dữ liệu không thành công!');
                    },

                });
            });
            self.$el.find("#clear_diagram").unbind("click").bind("click", function () {
                self.$el.find(self.diagram_container).data('gonrin').diagram_deleteBlocks();
                self.handleBlockList();
            });
            self.$el.find("#refresh_diagram").unbind("click").bind("click", function () {
                if (!!self.model.get("stored_map")) {
                    self.$el.find(self.diagram_container).data('gonrin').diagram_deleteBlocks();
                    self.$el.find(self.diagram_container).data('gonrin').diagram_import(self.model.get("stored_map"));
                    self.handleBlockList();
                }
            });
            self.$el.find('[data-click="nav-item"]').unbind("click").bind("click", function () {
                if (self.$el.find(this).hasClass('navactive')) {
                    console.log('navactive==true');
                    return false;
                }
                // let task_status = self.$el.find(this).data('value');
                let task_status = this.dataset.value;
                self.renderBlockList(self.model.get("project_id"), task_status);
                self.$el.find('[data-click="nav-item"].navactive').addClass('navdisabled').removeClass('navactive');
                self.$el.find(this).addClass('navactive').removeClass('navdisabled');
                return true;
            });
            self.$el.find('#closecard').unbind("click").bind("click", function () {
                // alert(this.dataset.value);
                if (this.dataset.value == '1' || this.dataset.value == 1) {
                    this.dataset.value = 0;
                    console.log('position ============', this.getBoundingClientRect().left);
                    self.$el.find('#leftcard').css('margin-left', '-361px');
                    self.$el.find(self.diagram_canvas).css({
                        'left': '0px',
                        'width': '100%',
                        'overflow': 'visible'
                    });
                    self.$el.find('#closecard img').attr('src', `${static_url}/assets/diagram/expand.svg`);
                } else {
                    this.dataset.value = 1;
                    self.$el.find('#leftcard').css('margin-left', '0px');
                    self.$el.find(self.diagram_canvas).css({
                        'left': '361px',
                        'width': 'calc(100% - 361px)',
                        'overflow': 'auto'
                    });
                    self.$el.find('#closecard img').attr('src', `${static_url}/assets/diagram/closeleft.svg`);
                }
            });

            let $textEl = self.$el.find("#block_list_search");
            let time_outs = [];
            let stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    self.text_search = $textEl.val().trim();
                    let curr_status = self.$el.find('.navactive.dg-nav-item').data('value')
                    time_outs.push(setTimeout(function () {
                        self.renderBlockList(self.model.get("project_id"), curr_status);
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
        },
        genTempId: function () {
            var self = this;
            let random_id = Math.floor((Math.random() * 1000000));
            let temp_id_0 = "temp_id_29492_" + random_id;
            if (self.tempTaskIds.includes(temp_id_0)) { self.genTempId(); }
            self.tempTaskIds.push(temp_id_0);
            console.log('self.tempTaskIds===========================', self.tempTaskIds);
            return temp_id_0;
        },
        create_new_step: function (temp_id) {
            var self = this;
            if (!temp_id) {
                return false;
            }
            console.log('create_new_step===================================');
            let task_name = 'CNT0001';
            if (!!temp_id) {
                task_name = temp_id.replace('temp_id_29492_', 'CNT');
            }
            console.log('temp_id========================', temp_id);
            let project_process_id = self.model.get("id");
            let data = JSON.stringify({
                project_id: self.model.get("project_id"),
                project_process_id: project_process_id,
                code: task_name,
                name: task_name,
                start_time: 1283721318
            });
            $.ajax({
                url: self.getApp().serviceURL + '/api/v1/' + self.subCollectionName,
                type: 'post',
                data: data,
                headers: {
                    'content-type': 'application/json'
                },
                dataType: 'json',
                success: function (response) {
                    console.log('response_success', response, response.id);
                    // id ="eed87c48-8f69-4736-9ed0-d4a49334ce87"
                    let o_item = document.querySelector(self.diagram_container).querySelector(
                        self.diagram_canvas).querySelector(`[data-uuid="${temp_id}"]`);
                    console.log('o_item===', o_item);
                    let option = { "data-uuid": response.id };
                    self.$el.find(self.diagram_container).data('gonrin').dg_update_element(
                        o_item, option, self.innerTaskHtml(response));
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
        saveModel: function (back_to_collection = false) {
            var self = this;
            if (!self.validateData()) {
                self.getApp().notify({ message: 'Information invalid!' }, { type: "danger" });
                return false;
            }
            self.getApp().showloading();
            let temp_stored_map = self.$el.find(self.diagram_container).data('gonrin').diagram_output();
            if (!!temp_stored_map && !!temp_stored_map?.html) {
                temp_stored_map.html = temp_stored_map?.html.replaceAll(static_url + "/", "/static/");
            }
            self.model.set({
                "stored_map": temp_stored_map,
                "steps_in_diagram": self.$el.find(self.diagram_container).data('gonrin').diagram_toArray()
            });
            console.log('self_model==================', self.model.toJSON());
            self.model.save(null, {
                success: function (model, respose, options) {
                    // console.log("respose=====",model,respose,options);
                    self.getApp().notify(self.getApp().translate("save_successfully"));
                    if (back_to_collection) {
                        self.show_header_and_sidebar();
                        self.getApp().getRouter().navigate(self.collectionName + "/collection");
                    }
                },
                error: function (model, xhr, options) {
                    self.getApp().notify(self.getApp().translate("save_error"));
                },
                complete: function () {
                    self.getApp().hideloading();
                }
            });
        },
    });
});