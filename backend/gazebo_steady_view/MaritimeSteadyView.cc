#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <mutex>
#include <optional>

#include <gz/common/Console.hh>
#include <gz/gui/Application.hh>
#include <gz/gui/GuiEvents.hh>
#include <gz/gui/MainWindow.hh>
#include <gz/gui/Plugin.hh>
#include <gz/math/Pose3.hh>
#include <gz/msgs/pose_v.pb.h>
#include <gz/plugin/Register.hh>
#include <gz/rendering/Camera.hh>
#include <gz/rendering/RenderEngine.hh>
#include <gz/rendering/RenderingIface.hh>
#include <gz/rendering/Scene.hh>
#include <gz/transport/Node.hh>

namespace maritime
{
class SteadyView final : public gz::gui::Plugin
{
  public: void LoadConfig(const tinyxml2::XMLElement *) override
  {
    this->title = "Steady Camera";
    this->node.Subscribe("/world/sea_mission/pose/info", &SteadyView::OnPose, this);
    if (auto window = gz::gui::App()->findChild<gz::gui::MainWindow *>())
      window->installEventFilter(this);
    else
      gzwarn << "Steady Camera: missing main window" << std::endl;
  }

  protected: bool eventFilter(QObject *object, QEvent *event) override
  {
    if (event->type() == gz::gui::events::Render::kType && this->tracking)
      this->UpdateView();
    else if (event->type() == gz::gui::events::KeyReleaseOnScene::kType)
    {
      const auto key = static_cast<gz::gui::events::KeyReleaseOnScene *>(event);
      if (key->Key().Key() == Qt::Key_Escape)
        this->tracking = false;
    }
    return QObject::eventFilter(object, event);
  }

  private: void OnPose(const gz::msgs::Pose_V &message)
  {
    for (const auto &pose : message.pose())
    {
      if (pose.name() == "standard_vtol_gimbal_0")
      {
        const auto &position = pose.position();
        std::lock_guard<std::mutex> lock(this->poseMutex);
        this->vehiclePosition = gz::math::Vector3d{position.x(), position.y(), position.z()};
        return;
      }
    }
  }

  private: void UpdateView()
  {
    if (!this->scene)
      this->scene = gz::rendering::sceneFromFirstRenderEngine();
    if (!this->scene)
      return;
    if (!this->camera)
    {
      for (unsigned int i = 0; i < this->scene->NodeCount(); ++i)
      {
        this->camera = std::dynamic_pointer_cast<gz::rendering::Camera>(
            this->scene->NodeByIndex(i));
        if (this->camera)
          break;
      }
    }
    std::optional<gz::math::Vector3d> position;
    {
      std::lock_guard<std::mutex> lock(this->poseMutex);
      position = this->vehiclePosition;
    }
    if (!position)
      if (const auto vehicle = this->scene->NodeByName("standard_vtol_gimbal_0"))
        position = vehicle->WorldPosition();
    if (!this->camera || !position)
      return;

    using Clock = std::chrono::steady_clock;
    const auto now = Clock::now();
    const bool starting = this->lastRender == Clock::time_point{};
    if (starting)
    {
      this->anchor = *position;
    }
    else
    {
      // Critically damp the position in world coordinates. Airframe rotation
      // never changes the observer's offset, horizon, or heading.
      const double dt = std::clamp(
          std::chrono::duration<double>(now - this->lastRender).count(), 0.0, 0.25);
      constexpr double response = 11.0;
      const double decay = std::exp(-response * dt);
      const auto error = this->anchor - *position;
      const auto step = (this->velocity + error * response) * dt;
      this->anchor = *position + (error + step) * decay;
      this->velocity = (this->velocity - step * response) * decay;
    }
    this->lastRender = now;
    this->camera->SetWorldPose({this->anchor + this->offset, this->orientation});
    if (starting)
    {
      if (const char *readyPath = std::getenv("MARITIME_GAZEBO_CAMERA_READY"))
        std::ofstream(readyPath) << "ready\n";
      gzmsg << "Maritime steady camera ready" << std::endl;
    }
  }

  private: gz::rendering::ScenePtr scene;
  private: gz::rendering::CameraPtr camera;
  private: std::atomic_bool tracking{true};
  private: std::chrono::steady_clock::time_point lastRender;
  private: gz::math::Vector3d anchor{0, 0, 0};
  private: gz::math::Vector3d velocity{0, 0, 0};
  private: const gz::math::Vector3d offset{-15, -8, 7};
  private: const gz::math::Quaterniond orientation{
      0, std::atan2(7, std::hypot(15, 8)), std::atan2(8, 15)};
  private: std::mutex poseMutex;
  private: std::optional<gz::math::Vector3d> vehiclePosition;
  private: gz::transport::Node node;
};
}

GZ_ADD_PLUGIN(maritime::SteadyView, gz::gui::Plugin)
