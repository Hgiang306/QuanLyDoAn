define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var template = require("text!./tpl/post_view.html");
  var schema = require('json!schema/PostSchema.json');
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");


  return Gonrin.View.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",

    content_el: "#post_comments",

    render: function () {
      const self = this;
      console.log("viewData==============================================================", self.viewData);
      self.render_content();
    },
     render_content: function () {
      const self = this;
      let post_id = self.viewData?.id ? self.viewData.id : '';
      // let post_content = self.viewData?.content ? self.viewData.content : '';
      let post_title = self.viewData?.title ? self.viewData.title : '';
      let post_description = self.viewData?.description ? self.viewData.description : '';
      let post_profile_url = self.viewData?.author_profile_url ?
        self.viewData.author_profile_url.replace("/static", static_url) :
        static_url + 'images/icons/user_default.png';
      let post_author_name = self.viewData?.author_name ? self.viewData.author_name : '(No author)';
      let post_publish_at = self.viewData?.publish_at ?
        moment.unix(self.viewData.publish_at).format("MMM DD, YYYY HH:mm") : '';
      let post_picture_url = self.viewData?.picture_url ?
        self.viewData.picture_url.replace("/static", static_url) :
        static_url + 'images/default_image.jpg';


      let html_content = `<div class="d-flex justify-content-start mb-3"> 
          <div class="pt-3 me-3 float-start ">
            <div class="avatar" style="width: 3rem; height: 3rem;">
              <img src="${post_profile_url}" class="avatar-img">
              <span class="avatar-status bg-success"></span>
            </div>
          </div>
          <div class="row" style="flex-grow: 1; max-width: calc(100% - 4rem);"> 
            <div class="col-12"><span class="text-medium-emphasis">${post_author_name}</span>
            </div>
            <div class="col-12 text-dark" style="overflow-wrap: break-word !important;">                
              <small class="text-medium-emphasis mt-1">${post_publish_at}</small></div>
          </div>
        </div>
        <div class="text-bold">${post_title}</div>
        <div>${post_description}</div>
        <div class="text-center"><a href="#pinboard/post/detail?post_id=${post_id}" target="_blank" rel="noopener noreferrer">See more..</a></div>
        <div class="mt-3 mb-3"><img src="${post_picture_url}" style="width: 100%;" alt="" srcset=""></div>`;
      let content = $(html_content);
      self.$el.find('#post_content').html(content);
    },

  });
});
