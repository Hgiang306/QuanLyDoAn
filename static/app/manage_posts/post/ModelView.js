define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/PostSchema.json");
  var Helper = require("app/common/Helper");
  let content_editor = null;
  let stored_data_model = {};

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "post",
    tools: [
      {
        name: "defaultgr",
        type: "group",
        groupClass: "toolbar-group float-end",
        buttons: [
          {
            name: "back",
            type: "button",
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"),
            command: function () {
              var self = this;
              self.getApp().getRouter().navigate(self.collectionName + "/collection");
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
              let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                  <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                  <div style="text-align: center; font-size: 1.5rem;">
                    <div class="mt-2">Are you sure you want to delete?</div>
                  </div>
              </div>`;
              gonrin.dialog.confirm(message_, function (result) {
                if (result) {
                  self.model.destroy({
                    success: function (model, response) {
                      self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                      // self.getApp().getRouter().navigate("OrganizationProv/collection");
                      self.getApp().getRouter().navigate(self.collectionName + "/collection");
                    },
                    error: function (model, xhr, options) {
                      self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                    }
                  });
                  return;
                }
              });
              if (window.matchMedia('(max-width: 576px)').matches) {
                $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
              } else {
                $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
              }
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam('id');
            },
          },
        ],
      },
    ],
    validateData: function () {
      var self = this;
      return true;
      let return_value = true;
      var keys = {
        "name": "Task name",
        "project_id": "Project ID"
      }
      let notify_value = '';
      self.$el.find('.is-valid').removeClass('is-valid');
      self.$el.find('.is-invalid').removeClass('is-invalid');
      for (var i = 0; i < Object.keys(keys).length; i++) {
        var key = Object.keys(keys)[i];
        if (!self.model.get(key)) {
          notify_value = notify_value + keys[key] + ', ';
          self.$el.find('#' + key).addClass('is-invalid');
          if (key === 'start_time') {
            self.$el.find('#' + key).parent().find('input').addClass('is-invalid');
          }
          return_value = false;
        } else {
          self.$el.find('#' + key).addClass('is-valid');
          // if ((key !== "quocgia_id") && (key !== "gioi_tinh")) {
          //     self.model.set(key, self.model.get(key).trim());
          // }
        }
      };
      if (!return_value) {
        self.getApp().notify({ message: "Please fill in " + notify_value }, { type: 'warning' });
      }
      return return_value;
    },
    initialize: function () {
      this.getApp().showloading();
      // this.stored_data_model = {};
    },
    render: function () {
      var self = this;
      content_editor = null;
      stored_data_model = {};
      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        this.model.set("id", model_id);
        this.model.fetch({
          success: function (data) {
            self.applyBindings();
            self.registerEvents();
          },
          error: function () {
            self.getApp().notify(
              { message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" }
            );
          },
          complete: function () {
            self.getApp().hideloading();
          }
        });
      } else {
        self.applyBindings();
        self.registerEvents();
        self.getApp().hideloading();
      }
    },
    saveModel: function () {
      var self = this;

      self.model.set(stored_data_model);
      let editor_val = content_editor.getData();
      self.model.set({
        "content": editor_val
      });

      if (!self.validateData()) {
        return false;
      }
      self.model.save(null, {
        success: function (model, respose, options) {
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self.getApp().notify(
              { message: "Có lỗi xảy ra, vui lòng thử lại sau" }, { type: "danger" }
            );
          }
        },
      });
    },
    registerEvents: function () {
      var self = this;

      
      var model_id = self.getApp().getRouter().getParam("id");
      let publish_at_el = self.$el.find("#publish_at");
      publish_at_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("publish_at", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });

      if (!!self.model.get("publish_at")) {
        publish_at_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("publish_at")) * 1000))
      } else { publish_at_el.datepicker().data("datepicker").selectDate(new Date()) }

      self.switchUI();

      let content_val = self.model.get("content");
      if (!content_val) {
        content_val = `<p>Notification Template Content</p>`;
      }
      self.$el.find("#content").html(content_val);
      DecoupledEditor
        .create(document.querySelector('#content'), {
          fontSize: {
            options: [
              9, 11, 13, 15, 17, 19, 21
            ]
          }
        })
        .then(editor => {
          const toolbarContainer = document.querySelector('#toolbar-container');

          toolbarContainer.appendChild(editor.ui.view.toolbar.element);
          content_editor = editor;
        })
        .catch(error => {
          console.error(error);
        });
      self.selectize_post_category();

      // let picture_url = self.model.get("picture_url");
      // if (!!picture_url) {
      //   let picturelink = picture_url.replace("/static", static_url);
      //   self.$el.find('#picture_preview').attr("src", picturelink);
      // }

      self.$el.find(`[data-id="add_picture"]`).unbind("click").bind("click", function (event) {
        event.preventDefault();
        if (!model_id) { return false; }
        // creating input on-the-fly
        let input_attach_file = $(document.createElement("input"));
        input_attach_file.attr("type", "file");
        // add onchange handler if you wish to get the file :)
        input_attach_file.trigger("click"); // opening dialog
        input_attach_file.on('change', function (event) {
          let selectedFile = event.target.files[0];
          let size = selectedFile.size;
          let file_name = selectedFile.name;
          let type_of_file = file_name.split(".").pop();
          // Validate file
          if (size <= 10000000) {
            if (type_of_file === "png" || type_of_file === "jpg" || type_of_file === "PNG" || type_of_file === "JPG") {
              self.upload_func(selectedFile, model_id);
            } else {
              self.getApp().notify({ message: "File is not in the correct format. Please select a file in PNG or JPG format" }, { type: "warning" });

            }
          } else {
            self.getApp().notify({ message: "The file is too large, please choose a smaller file" }, { type: "warning" });
          }
        });
        return false; // avoiding navigation
      });

      self.get_picture(model_id);
    },
    switchUI: function () {
      var self = this;
      self.$el.find(".switch input[id='is_feature']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("is_feature", true);
        } else {
          self.model.set("is_feature", false);
        }
      });
      if (!!self.model.get("is_feature")) {
        self.$el.find(".switch input[id='is_feature']").prop("checked", true);
      }
    },

    load_post_category: function (query = '', callback) {
      var self = this;

      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'code': { '$likeI': query } },
            { 'title_for_search': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "post_category" +
        "?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
    selectize_post_category: function (category) {
      var self = this;
      var count = 0;
      var $select = self.$el.find(`#category_id`).selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["code", "name", "name_for_search"],
        preload: true,
        placeholder: 'Choose post category ...',
        selectOnTab: true,

        load: function (query, callback) {
          let select_val = self.model.get('category_id');
          if (count == 0 && !!self.model.get('category_id') && !!self.model.get('category_name')) {
            self.$el.find(`#category_id`)[0].selectize.addOption({
              id: select_val,
              name: self.model.get(`category_name`)
            })
            self.$el.find(`#category_id`)[0].selectize.setValue(select_val);
            count += 1;
          }
          self.load_post_category(query, callback);
        },
        render: {
          item: function (item, escape) {
            let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
            return '<div class="item_selectize px-2">' + html + '</div>';
          },
          option: function (item, escape) {
            let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
            return '<div class="option_item_selectize px-2">' + html + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let obj = self.$el.find("#category_id")[0].selectize.options[value];
          let new_obj = {};
          new_obj["category_id"] = value;
          new_obj["category_name"] = obj.name;
          stored_data_model = {
            ...stored_data_model, ...new_obj
          };
        },
        onItemRemove: function () {
          stored_data_model["category_id"] = null;
          stored_data_model["category_name"] = null;
        }
      });
    },
    upload_func: function (selectedFile, post_id = null) {
      var self = this;
      // $.LoadingOverlay("show");
      if (!post_id) { return false; }
      var url = self.getApp().serviceURL + self.urlPrefix + "upload/" +
        self.collectionName + "/picture/" + post_id;
      var form = document.createElement('form');
      form.enctype = "multipart/form-data";
      //FormData object to store all form key/values
      var formData = new FormData(form);
      if (selectedFile) {
        var file_name = selectedFile.name;
        formData.append('file', selectedFile, file_name); //task_attachment
      }
      // formData.append("project_id", project_id);
      // formData.append("post_id", post_id);
      var request = new XMLHttpRequest();
      request.onreadystatechange = function () {
        let this_ = this;
        if (request.readyState === XMLHttpRequest.DONE) {
          let res = JSON.parse(request.responseText);
          if (!!res) {
            self.getApp().notify({ message: "Post file " + (res?.name) + " successful" },
              { type: "success" }, 300);
            console.log("response_text========================================", res);
            self.get_picture(post_id);            
            // self.model.unset("picture_url");     
            self.model.unset("picture_urls");
          }
          else {
            try {
              self.getApp().notify({ message: "ERROR:" + (res.error_message ?? '') }, { type: "danger" }, 300);
            } catch (err) {
              self.getApp().notify({ message: "UNKNOWN ERROR" }, { type: "danger" }, 300);
            }
          }
        }
      };
      request.open("POST", url);
      let token = getCookie("X-USER-ID");
      request.setRequestHeader("X-USER-ID", token);
      let key = 'X-USER-TOKEN';
      request.send(formData);
      // self.getApp().notify({ message: res.message }, { type: "success" }, 300);
      // self.getApp().router.refresh();
      // $.LoadingOverlay("hide");
    },
    get_picture: function (post_id=null) {
      var self = this;
      if (!post_id) {
        return false;
      }
      console.log("get_picture--------------", post_id);
      let ajax_url = self.getApp().serviceURL + self.urlPrefix + "picture/post/" + post_id;
      $.ajax({
        url: ajax_url,
        type: "GET",
        dataType: "json",
        beforeSend: function () {
          self.getApp().showloading();
        },
        success: function (response) {
          console.log("response--------------", response);
          self.render_picture(response);
        },
        error: function () {
          console.log("error--------------");
        },
        complete: function () {
          self.getApp().hideloading();
        }
      });
    },
    render_picture: function (picture_base64 = null) {
      const self = this;
      console.log("picture_base64=================================", picture_base64);

      if (!picture_base64) {
        return false
      }
      if (!picture_base64["picture_base64"]) {
        return false
      }
      let image_html = `<img src="data:image/png;base64,${picture_base64["picture_base64"]}"/>`
      image_html = image_html +
        `<div class="text-center text-dark text-bold mt-2">Picture preview</div>`;
      // picture_preview      
      self.$el.find('#picture_preview').html(image_html);
      self.$el.find('#picture_preview').show();
    },
  });
});
