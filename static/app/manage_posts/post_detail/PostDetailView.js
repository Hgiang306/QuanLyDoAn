define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var template = require("text!./tpl/post_detail_view.html");
  var schema = require('json!schema/PostSchema.json');
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var PostCommentView = require('app/manage_posts/post_detail/post_comment/CommentView');
  // let store_data = {};

  return Gonrin.View.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "post",
    pathCollectionName: "pinboard/post/detail",
    content_el: "#post_content",
    comment_el: "#post_comments",
    view_element: "#post_detail_container",
    react_path: "post_react",

    initialize: function () {
      this.getApp().showloading();
      // this.stored_data_model = {};
    },
    render: function () {
      const self = this;
      // store_data = {};
      self.fetch_data();
    },
    fetch_data: function () {
      const self = this;
      let post_id = self.getApp().getRouter().getParam("post_id");
      if (!post_id) {
        return false;
      }
      let ajax_url = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName + "/" + post_id;
      $.ajax({
        url: ajax_url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          console.log("response========================", response);
          // store_data = response;
          self.render_content(response);
          self.render_comment(post_id);
          // self.count_comments_reacts(post_id);
        },
        error: function () {
          console.log("fetch_data_error--------------");
        },
        complete: function () {
          self.getApp().hideloading();
        }
      });
    },
    render_content: function (post_data = null) {
      const self = this;
      if (!post_data) {
        return '';
      }      
      // let post_id = this.getApp().getRouter().getParam("post_id");
      let post_id = post_data?.id ? post_data.id : '';
      let post_title = post_data?.title ? post_data.title : '';
      let post_content = post_data?.content ? post_data.content : '';
      let post_category_id = post_data?.category_id ? post_data.category_id : '';
      let post_category_name = post_data?.category_name ? '(' + post_data.category_name + ')' : '';
      // let post_description = post_data?.description ? post_data.description : '';
      let post_profile_url = post_data?.author_profile_url ?
        post_data.author_profile_url.replace("/static", static_url) :
        static_url + 'images/icons/user_default.png';
      let post_author_name = post_data?.author_name ? post_data.author_name : '(No author)';
      let post_publish_at = post_data?.publish_at ?
        moment.unix(post_data.publish_at).format("MMM DD, YYYY HH:mm") : '';
      let post_picture_url = static_url + 'images/default_image.jpg';

      let like_active = '', dislike_active = '', react_status = 0;
      if (!!post_data?.self_post_react && post_data.self_post_react == 1) {
        like_active = "react_active"; react_status = 1;
      } else if (!!post_data?.self_post_react && post_data.self_post_react == -1) {
        dislike_active = "react_active"; react_status = -1;
      }

      let html_content = `<div class="d-flex justify-content-start mb-3">
            <div class="pt-3 me-3 float-start ">
                <div class="avatar" style="width: 3rem; height: 3rem;">
                    <img src="${post_profile_url}" class="avatar-img">
                    <span class="avatar-status bg-success"></span>
                </div>
            </div>
            <div class="row" style="flex-grow: 1; max-width: calc(100% - 4rem);">
                <div class="col-12"><span class="text-medium-emphasis">${post_author_name}</span></div>
                <div class="col-12 text-dark" style="overflow-wrap: break-word !important;">
                    <small class="text-medium-emphasis mt-1">${post_publish_at}</small>
                    <span class="text-medium-emphasis text-dark ms-3">
                        <a href="#pinboard/posts?category_id=${post_category_id}" target="_self"
                            rel="noopener noreferrer">${post_category_name}</a></span>
                </div>
            </div>
        </div>
        <div class="text-bold">${post_title}</div>
        <div>${post_content}</div>
        <div class="mt-3 mb-3 text-center" id="post_picture">
          <img src="${post_picture_url}" style="width: 100%;" alt="" srcset=""></div>`;
      // let content = $(html_content);
      // self.$el.find('#post_content').html(content);

      let post_card = `<div class="row" data-object="post_card" data-status="${react_status}">
        <div class="col-md-12">
          ${html_content}
          <div class="col-md-12">
            <div class="d-flex justify-content-around align-items-center">
              <div class="text-bold hover-pointer ${like_active}" data-status="1" data-click="react">
                <span class="text-bold me-3" id="post_detail_count_like">${post_data?.count_like || ''}</span>
                <span class="fas fa-thumbs-up fa-xl hover-pointer"></span>
              </div>
              <div class="text-bold hover-pointer ${dislike_active}" data-status="-1" data-click="react">
                <span class="text-bold me-3" id="post_detail_count_dislike">${post_data?.count_dislike || ''}</span>
                <span class="fas fa-thumbs-down fa-xl hover-pointer"></span>
              </div>
              <div class="text-bold hover-pointer">
                <span class="text-bold me-3" id="post_detail_count_comment">${post_data?.count_comment || ''}</span>
                <span class="fas fa-comment fa-xl hover-pointer"></span>
              </div>
            </div>
          </div>
        </div>
      </div>`;
      self.get_picture(post_id);
      // return $(post_card);
      self.$el.find(self.view_element).append($(post_card));
      self.$el.find('[data-click="react"]').unbind("click").bind("click", function (event) {
        console.log("registerEvents", event);
        let element = this;
        // let post_id = self.$el.find(element).attr("data-id");
        let post_id = self.getApp().getRouter().getParam("post_id");
        let author_user_id = self.getApp()?.currentUser?.id;
        let ele_react_status = parseInt(self.$el.find(element).attr("data-status"));
        // data - object="post_card" data - status="${react_status}"
        let post_card_react_status =
          parseInt(self.$el.find(element).closest(`[data-object="post_card"]`).attr("data-status"));
        let new_react_status = 0;
        if (ele_react_status != post_card_react_status) {
          new_react_status = ele_react_status;
        }

        self.process_react(post_id, author_user_id, new_react_status);
      });
    },
    render_comment: function (post_id = null) {
      console.log("render_comment---------------------------------------------------", post_id);
      if (!post_id) { return false; }
      const self = this;
      let postCommentView = new PostCommentView({
        el: self.$el.find('#post_comments'),
        viewData: { "post_id": post_id }
      });
      postCommentView.render();
    },
    count_comments_reacts: function (post_id = null) {
      const self = this;
      let url = (self.getApp().serviceURL || "") + self.urlPrefix + "count_comments_reacts_post/" + post_id;
      $.ajax({
        url: url,
        dataType: "json",
        success: function (data) {
          console.log("count_comments_reacts=========================================================", data);
          self.$el.find("#post_detail_count_like").html((data?.count_like || ''));
          self.$el.find("#post_detail_count_dislike").html((data?.count_dislike || ''));
          self.$el.find("#post_detail_count_comment").html((data?.count_comment || ''));
        },
        error: function (XMLHttpRequest, textStatus, errorThrown) {
          console.log("totalComments is error");
        }
      });
    },
    process_react: function (post_id = null, author_user_id = null, react_status = 0) {
      console.log("CommentView Process process_react");
      let data = JSON.stringify({
        post_id: post_id,
        author_user_id: author_user_id,
        react_status: react_status
      });
      const self = this;
      $.ajax({
        url: self.getApp().serviceURL + self.urlPrefix + self.react_path,
        type: 'post',
        data: data,
        dataType: 'json',
        success: function (data) {
          console.log("comment_likes_SUCCESS=============================", data);
          if (!data) { return false }

          self.$el.find('[data-click="react"]').removeClass("react_active");
          if (data.react_status == 1 || data.react_status == '1') {
            self.$el.find('[data-click="react"][data-status="1"]').addClass("react_active");
          } else if (data.react_status == -1 || data.react_status == '-1') {
            self.$el.find('[data-click="react"][data-status="-1"]').addClass("react_active");
          }
          let count_like = data?.count_like ? data.count_like : '';
          let count_dislike = data?.count_dislike ? data.count_dislike : '';
          self.$el.find('#post_detail_count_like').html(count_like);
          self.$el.find('#post_detail_count_dislike').html(count_dislike);

          self.$el.find(`[data-object="post_card"]`).attr("data-status", data.react_status);

        },
        error: function (request, textStatus, errorThrown) {
          //console.log(request);
          try {
            self.getApp().notify($.parseJSON(request.responseJSON).error_message);
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
          }
        }
      });
    },
    get_picture: function (post_id = null) {
      var self = this;
      if (!post_id) {
        return false;
      }
      console.log("get_picture_preview--------------", post_id);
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
          // self.render_picture(response);
          self.render_picture(response["picture_base64"][0]);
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
      // if (!picture_base64["picture_base64"]) {
      //   return false
      // }
      let image_html = `<img src="data:image/png;base64,${picture_base64}"/>`
      self.$el.find('#post_picture').html(image_html);
    },
  });
});
