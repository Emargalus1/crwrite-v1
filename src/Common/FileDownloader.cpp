#include "FileDownloader.h"
#include <Common/Logger.h>

#include <stdexcept>
#include <boost/asio.hpp>
#include <boost/asio/ssl.hpp>
#include <boost/beast/http.hpp>
#include <boost/beast/core/flat_buffer.hpp>
#include <vector>

namespace asio = boost::asio;

using namespace std;
using namespace asio;
using asio::ip::tcp;
using namespace MillLogger;

void FileDownloader::DownloadFile(const URL& url, const fs::path& outFilePath)
{
	const std::string prefix = "https://s3.amazonaws.com/";
	const std::string address = url.ToString();
	if (address.compare(0, prefix.size(), prefix) != 0 || address.size() == prefix.size()) {
		throw std::runtime_error("Unsupported download URL");
	}
	const std::string target = address.substr(prefix.size() - 1);
	for (unsigned char ch : target) {
		if (ch <= 32 || ch >= 127 || ch == '#') throw std::runtime_error("Invalid download request target");
	}
	// Do not open or truncate the destination until the HTTP message is complete.
	const auto body = GetFile("s3.amazonaws.com", target);
	std::ofstream ofs(outFilePath, std::ios::binary | std::ios::trunc);
	if (!ofs) throw std::runtime_error("Unable to open download destination");
	ofs.write(body.data(), static_cast<std::streamsize>(body.size()));
	ofs.close();
	if (!ofs) throw std::runtime_error("Unable to write complete download");
}

std::vector<char> FileDownloader::GetFile(const std::string& serverName, const std::string& getCommand)
{
	boost::system::error_code errorCode;
	asio::io_context ioService;
	asio::ssl::context ctx(asio::ssl::context::sslv23);
	ctx.set_default_verify_paths();
	asio::ssl::stream<asio::ip::tcp::socket> socket(ioService, ctx);

	// Get a list of endpoints corresponding to the server name.
	tcp::resolver resolver(ioService);
	const auto endpoints = resolver.resolve(serverName, "https");

	socket.set_verify_mode(asio::ssl::verify_peer);
	socket.set_verify_callback(asio::ssl::host_name_verification(serverName));
	if (!SSL_set_tlsext_host_name(socket.native_handle(), serverName.c_str())) {
		throw std::runtime_error("TLS server name setup failed");
	}
	asio::connect(socket.lowest_layer(), endpoints, errorCode);
	if (errorCode) throw boost::system::system_error(errorCode);

	socket.handshake(asio::ssl::stream_base::client, errorCode);
	if (errorCode) throw boost::system::system_error(errorCode);

	namespace http = boost::beast::http;
	http::request<http::empty_body> request(http::verb::get, getCommand, 11);
	request.set(http::field::host, serverName);
	request.set(http::field::connection, "close");
	http::write(socket, request);
	boost::beast::flat_buffer buffer;
	http::response_parser<http::vector_body<char>> parser;
	parser.header_limit(16384);
	parser.body_limit(32 * 1024 * 1024);
	http::read_header(socket, buffer, parser);
	if (parser.get().result() != http::status::ok || (!parser.content_length() && !parser.chunked())) {
		throw std::runtime_error("Unexpected or unframed HTTP download response");
	}
	http::read(socket, buffer, parser);
	if (!parser.is_done() || parser.get().body().empty()) throw std::runtime_error("Incomplete or empty download");
	return std::move(parser.get().body());
}
